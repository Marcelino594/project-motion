/**
 * Hybrid Cloud/Local Asset Loader
 * 
 * 1. Check local Tauri app_data cache first
 * 2. If not found, fetch from remote API (Iconify for SVGs)
 * 3. Auto-cache downloaded assets for offline use
 * 4. Graceful fallback to geometric primitives on error
 */

import * as PIXI from 'pixi.js';

// ───────────────────────────────────────────
// Runtime environment detection
// ───────────────────────────────────────────
let isTauri = false;
let fsModule: typeof import('@tauri-apps/plugin-fs') | null = null;

async function initTauri() {
  try {
    // Only available inside the Tauri webview
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      fsModule = await import('@tauri-apps/plugin-fs');
      isTauri = true;
    }
  } catch {
    isTauri = false;
  }
}

// Initialize on module load
const tauriReady = initTauri();

// ───────────────────────────────────────────
// Paths
// ───────────────────────────────────────────
const SHAPES_DIR = 'shapes';
const ANIMATIONS_DIR = 'animations';

function sanitizeKey(key: string): string {
  // Join multi-word keys with dashes for Iconify compatibility
  return key.trim().replace(/[^a-z0-9_-]/gi, '-').toLowerCase().replace(/-+/g, '-');
}

// ───────────────────────────────────────────
// Local FS helpers (Tauri only)
// ───────────────────────────────────────────
async function ensureDir(dir: string): Promise<void> {
  if (!isTauri || !fsModule) return;
  try {
    const exists = await fsModule.exists(dir, { baseDir: fsModule.BaseDirectory.AppData });
    if (!exists) {
      await fsModule.mkdir(dir, { baseDir: fsModule.BaseDirectory.AppData, recursive: true });
    }
  } catch {
    // Ignore — directory may already exist
  }
}

async function readLocalAsset(dir: string, filename: string): Promise<string | null> {
  if (!isTauri || !fsModule) return null;
  try {
    const path = `${dir}/${filename}`;
    const exists = await fsModule.exists(path, { baseDir: fsModule.BaseDirectory.AppData });
    if (!exists) return null;
    const data = await fsModule.readTextFile(path, { baseDir: fsModule.BaseDirectory.AppData });
    return data;
  } catch {
    return null;
  }
}

async function writeLocalAsset(dir: string, filename: string, content: string): Promise<void> {
  if (!isTauri || !fsModule) return;
  try {
    await ensureDir(dir);
    const path = `${dir}/${filename}`;
    await fsModule.writeTextFile(path, content, { baseDir: fsModule.BaseDirectory.AppData });
  } catch (e) {
    console.warn('[AssetLoader] Failed to cache asset:', e);
  }
}

// ───────────────────────────────────────────
// Remote fetch helpers
// ───────────────────────────────────────────
const ICONIFY_BASE = 'https://api.iconify.design';

/**
 * Fetch an SVG from the Iconify API.
 * 1. Tries direct lookups in common collections (mdi, ph, lucide etc)
 * 2. If those fail, uses the Iconify Search API to find the best match.
 */
async function fetchRemoteSVG(keyword: string): Promise<string | null> {
  const cleanKey = sanitizeKey(keyword);
  const iconSets = ['mdi', 'ph', 'lucide', 'tabler', 'carbon'];

  // --- Step 1: Direct Collection Lookups ---
  for (const set of iconSets) {
    try {
      const url = `${ICONIFY_BASE}/${set}/${cleanKey}.svg`;
      const response = await fetch(url);
      if (response.ok) {
        const text = await response.text();
        if (text.includes('<svg')) return text;
      }
    } catch { continue; }
  }

  // --- Step 2: Search API Logic ---
  try {
    console.log(`[AssetLoader] Direct icons for "${cleanKey}" not found. Searching...`);
    const searchUrl = `${ICONIFY_BASE}/search?query=${encodeURIComponent(keyword)}&limit=1`;
    const searchRes = await fetch(searchUrl);
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData.icons && searchData.icons.length > 0) {
        const bestMatch = searchData.icons[0]; // e.g. "fxemoji:crescentmoon"
        const [prefix, name] = bestMatch.split(':');
        
        console.log(`[AssetLoader] Found best match: ${bestMatch}`);
        const iconUrl = `${ICONIFY_BASE}/${prefix}/${name}.svg`;
        const iconRes = await fetch(iconUrl);
        if (iconRes.ok) {
          const text = await iconRes.text();
          if (text.includes('<svg')) return text;
        }
      }
    }
  } catch (e) {
    console.warn('[AssetLoader] Search API search failed:', e);
  }

  return null;
}

/**
 * Fetch animation preset JSON from a remote source.
 * Placeholder: can be pointed at a custom API or GitHub raw URL.
 */
async function fetchRemoteAnimation(keyword: string): Promise<Record<string, unknown> | null> {
  const cleanKey = sanitizeKey(keyword);
  try {
    // Placeholder URL — replace with your own animation preset API
    const url = `https://raw.githubusercontent.com/project-motion/presets/main/animations/${cleanKey}.json`;
    const response = await fetch(url);
    if (response.ok) {
      return await response.json();
    }
  } catch {
    // Silently fail
  }
  return null;
}

// ───────────────────────────────────────────
// In-memory cache for current session
// ───────────────────────────────────────────
const memoryCache = new Map<string, string>();

// ───────────────────────────────────────────
// Public API
// ───────────────────────────────────────────

export type AssetLoadResult = {
  source: 'local' | 'remote' | 'fallback';
  svgData: string | null;
  texture: PIXI.Texture | null;
};

/**
 * Load a shape asset with the hybrid strategy:
 * 1. Check memory cache
 * 2. Check local Tauri app_data
 * 3. Fetch from Iconify API
 * 4. Auto-cache on success
 * 5. Fallback to null (caller draws geometric primitive)
 * 
 * @param keyword - The shape name from the NLP parser
 * @param onStatus - Callback to update UI status text
 */
export async function loadShapeAsset(
  keyword: string,
  onStatus?: (status: string) => void,
): Promise<AssetLoadResult> {
  await tauriReady;

  const cacheKey = `shape_${sanitizeKey(keyword)}`;
  const filename = `${sanitizeKey(keyword)}.svg`;

  // 1. Memory cache
  if (memoryCache.has(cacheKey)) {
    onStatus?.('Loaded from memory cache');
    const svgData = memoryCache.get(cacheKey)!;
    return { source: 'local', svgData, texture: await svgToTexture(svgData) };
  }

  // 2. Local Tauri filesystem
  onStatus?.('Checking local cache...');
  const localData = await readLocalAsset(SHAPES_DIR, filename);
  if (localData) {
    memoryCache.set(cacheKey, localData);
    onStatus?.('Loaded from local cache');
    return { source: 'local', svgData: localData, texture: await svgToTexture(localData) };
  }

  // 3. Remote fetch
  onStatus?.(`Fetching "${keyword}" from cloud...`);
  const remoteData = await fetchRemoteSVG(keyword);
  if (remoteData) {
    // Auto-cache locally
    memoryCache.set(cacheKey, remoteData);
    await writeLocalAsset(SHAPES_DIR, filename, remoteData);
    onStatus?.('Downloaded & cached');
    // Wrap texture conversion: a broken SVG must never crash the main thread
    let texture: PIXI.Texture | null = null;
    try { texture = await svgToTexture(remoteData); } catch (e) {
      console.warn(`[AssetLoader] svgToTexture failed for "${keyword}", using fallback:`, e);
    }
    if (!texture) {
      console.warn(`[AssetLoader] Asset not found, using geometric fallback for: "${keyword}"`);
      onStatus?.('Using geometric fallback');
      return { source: 'fallback', svgData: null, texture: null };
    }
    return { source: 'remote', svgData: remoteData, texture };
  }

  // 4. Fallback — log exactly what failed so the developer knows what to add
  console.warn(`[AssetLoader] Asset not found, using geometric fallback for: "${keyword}"`);
  onStatus?.('Using geometric fallback');
  return { source: 'fallback', svgData: null, texture: null };
}

/**
 * Load an animation preset with the hybrid strategy.
 */
export async function loadAnimationPreset(
  keyword: string,
  onStatus?: (status: string) => void,
): Promise<Record<string, unknown> | null> {
  await tauriReady;

  const filename = `${sanitizeKey(keyword)}.json`;

  // 1. Local check
  onStatus?.('Checking animation cache...');
  const localData = await readLocalAsset(ANIMATIONS_DIR, filename);
  if (localData) {
    try {
      return JSON.parse(localData);
    } catch { /* corrupted, re-fetch */ }
  }

  // 2. Remote fetch
  onStatus?.(`Fetching animation "${keyword}"...`);
  const remoteData = await fetchRemoteAnimation(keyword);
  if (remoteData) {
    await writeLocalAsset(ANIMATIONS_DIR, filename, JSON.stringify(remoteData));
    onStatus?.('Animation preset cached');
    return remoteData;
  }

  // 3. Fallback to built-in registry
  onStatus?.('Using built-in animation');
  return null;
}

/**
 * Convert an SVG string to a PixiJS Texture asynchronously via PIXI.Assets.
 */
async function svgToTexture(svgData: string): Promise<PIXI.Texture | null> {
  try {
    // Inject explicit high-res rasterization size
    let fixedSvg = svgData
      .replace(/width="[^"]+"/, 'width="512"')
      .replace(/height="[^"]+"/, 'height="512"');
    
    // 🔥 STRIP HARDCODED FILLS: To allow PixiJS .tint to work, we must remove 
    // existing fill attributes from children or set them to currentColor.
    fixedSvg = fixedSvg.replace(/fill="((?!none|#ffffff|white).)*?"/g, 'fill="currentColor"');
    fixedSvg = fixedSvg.replace(/style="[^"]*?fill:[^"]*?"/g, (match) => match.replace(/fill:[^;"]*/, 'fill:currentColor'));
    
    // Ensure currentColor is white so tinting works
    fixedSvg = fixedSvg.replace(/currentColor/g, '#ffffff');

    // Create a robust Base64 Data URI
    const base64 = btoa(unescape(encodeURIComponent(fixedSvg)));
    const url = `data:image/svg+xml;base64,${base64}`;
    
    // Explicitly tell PixiJS this is an SVG file
    const texture = await PIXI.Assets.load({ src: url, format: 'svg' });
    return texture;
  } catch (e) {
    console.warn('[AssetLoader] svgToTexture error:', e);
    return null;
  }
}

/**
 * Clear all cached assets (both memory and local filesystem).
 */
export async function clearAssetCache(): Promise<void> {
  memoryCache.clear();

  if (!isTauri || !fsModule) return;
  try {
    // Remove and recreate directories
    const exists = await fsModule.exists(SHAPES_DIR, { baseDir: fsModule.BaseDirectory.AppData });
    if (exists) {
      await fsModule.remove(SHAPES_DIR, { baseDir: fsModule.BaseDirectory.AppData, recursive: true });
    }
    const animExists = await fsModule.exists(ANIMATIONS_DIR, { baseDir: fsModule.BaseDirectory.AppData });
    if (animExists) {
      await fsModule.remove(ANIMATIONS_DIR, { baseDir: fsModule.BaseDirectory.AppData, recursive: true });
    }
  } catch (e) {
    console.warn('[AssetLoader] Failed to clear cache:', e);
  }
}

/**
 * Check if running inside Tauri (for conditional UI).
 */
export function isRunningInTauri(): boolean {
  return isTauri;
}
