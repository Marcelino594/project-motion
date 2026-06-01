/**
 * AI Parser — bridges the Gemini AI response to a ParsedIntent.
 *
 * Strategy:
 *   1. Call the Tauri `ask_ai` invoke command.
 *   2. Map the AI's JSON fields to ParsedIntent.
 *   3. If Tauri is unavailable OR the API call fails, fall back to the
 *      local keyword-matching NLP parser.
 */

import { invoke } from '@tauri-apps/api/core';
import { parsePrompt } from './parser';
import { ParsedIntent } from './types';

// ─────────────────────────────────────────────────────────────
// Colour name → hex mapping (mirrors App.tsx COLOR_HEX)
// ─────────────────────────────────────────────────────────────
const COLOR_NAME_MAP: Record<string, string> = {
  red: 'red', blue: 'blue', green: 'green', yellow: 'yellow',
  purple: 'purple', orange: 'orange', pink: 'pink', cyan: 'cyan',
  white: 'white', black: 'black', neon: 'neon',
};

// ─────────────────────────────────────────────────────────────
// Background alias normaliser
// ─────────────────────────────────────────────────────────────
const BG_ALIAS: Record<string, string> = {
  midnight: 'midnight', sunset: 'sunset', ocean: 'ocean',
  forest: 'forest', cyberpunk: 'cyberpunk', vaporwave: 'vaporwave',
  aurora: 'aurora', fire: 'fire', ice: 'ice', neon: 'neon',
  retro: 'retro', pastel: 'pastel',
};

// ─────────────────────────────────────────────────────────────
// Convert raw AI JSON → ParsedIntent
// ─────────────────────────────────────────────────────────────
export interface AISceneJSON {
  shape?: string;
  color?: string;
  hexColor?: string;
  animation?: string;
  position?: string;
  size?: string;
  speed?: string;
  count?: number;
  layout?: string;
  isContained?: boolean;
  background?: string | null;
  text?: string | null;
}

function mapAIResponseToIntent(ai: AISceneJSON): ParsedIntent {
  const layout = (['single', 'scatter', 'grid', 'spiral', 'row'].includes(ai.layout ?? ''))
    ? ai.layout as ParsedIntent['layout']
    : (ai.count && ai.count > 1 ? 'scatter' : 'single');

  const bgName = ai.background ? BG_ALIAS[ai.background.toLowerCase()] : null;
  let background: ParsedIntent['background'] = null;
  if (bgName) {
    // Gradient presets (simplified — let App.tsx or parser handle full expansion)
    background = { type: 'gradient', colors: [], angle: 180 };
    // Tag it so App.tsx can resolve it from the GRADIENT_MAP
    (background as any).__preset = bgName;
  }

  return {
    shape: ai.shape?.toLowerCase() ?? null,
    color: COLOR_NAME_MAP[ai.color?.toLowerCase() ?? ''] ?? ai.color?.toLowerCase() ?? null,
    animation: ai.animation ?? null,
    position: ai.position ?? null,
    size: ai.size ?? 'normal',
    speed: ai.speed ?? 'normal',
    range: null,
    background,
    count: typeof ai.count === 'number' && ai.count > 0 ? Math.min(ai.count, 200) : 1,
    layout,
    text: ai.text ?? undefined,
    colors: ai.color ? [COLOR_NAME_MAP[ai.color.toLowerCase()] ?? ai.color.toLowerCase()] : undefined,
    shapes: ai.shape ? [ai.shape.toLowerCase()] : undefined,
    boundary: ai.isContained ? 'contained' : undefined,
    targetPosition: ai.position ?? null,
  };
}

// ─────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────

export type ParseSource = 'ai' | 'nlp-fallback';

export interface ParseResult {
  intent: ParsedIntent;
  source: ParseSource;
  raw?: AISceneJSON;
  error?: string;
}

/**
 * Parse a user prompt using the AI (Gemini) backend.
 * Falls back to local NLP parser on any failure.
 *
 * @param userPrompt  The raw text typed by the user.
 * @param apiKey      The Gemini API key.
 * @param onStatus    Optional callback to report status text to the UI.
 */
export async function parseWithAI(
  userPrompt: string,
  apiKey: string,
  onStatus?: (msg: string) => void,
): Promise<ParseResult> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

  if (!isTauri) {
    console.warn('[AIParser] Not running inside Tauri — using NLP fallback.');
    return {
      intent: parsePrompt(userPrompt),
      source: 'nlp-fallback',
      error: 'Tauri environment not available',
    };
  }

  try {
    onStatus?.('🤖 AI is thinking…');

    if (!apiKey.trim()) {
      throw new Error('API key is empty');
    }

    const raw = await invoke<AISceneJSON>('ask_ai', { userPrompt, apiKey });

    console.log('[AIParser] Raw AI response:', raw);

    const intent = mapAIResponseToIntent(raw);

    onStatus?.('✓ AI parsed successfully');
    return { intent, source: 'ai', raw };

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[AIParser] Gemini call failed, falling back to NLP:', message);
    onStatus?.('⚠ AI unavailable — using keyword parser');

    return {
      intent: parsePrompt(userPrompt),
      source: 'nlp-fallback',
      error: message,
    };
  }
}
