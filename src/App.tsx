import { useState, useRef, useCallback, useEffect } from 'react';
import * as PIXI from 'pixi.js';
import gsap from 'gsap';
import {
  Play, Download, Wand2, Loader2, Video, RotateCcw,
  Sparkles, Palette, Activity, Gauge, Maximize, Pause, SlidersHorizontal, Key
} from 'lucide-react';
import { PixiCanvas } from './components/PixiCanvas';
import { ParsedIntent, BackgroundIntent } from './lib/types';
import { ExportManager } from './lib/exporter';
import { playAnimation } from './lib/animationRegistry';
import { loadShapeAsset } from './lib/assetLoader';
import { parseWithAI } from './lib/aiParser';
import type { ParseSource } from './lib/aiParser';

// ─────────────────────────────────────────────
// Color hex map (shape fill)
// ─────────────────────────────────────────────
const COLOR_HEX: Record<string, number> = {
  'red': 0xff3b30, 'blue': 0x007aff, 'green': 0x34c759,
  'yellow': 0xffcc00, 'neon': 0x39ff14, 'purple': 0xaf52de,
  'orange': 0xff9500, 'white': 0xffffff, 'pink': 0xff2d55,
  'black': 0x222222, 'cyan': 0x00bcd4,
};

// ─────────────────────────────────────────────
// Size → radius multiplier
// ─────────────────────────────────────────────
const SIZE_SCALE: Record<string, number> = {
  'tiny': 0.4, 'small': 0.65, 'normal': 1, 'large': 1.6, 'huge': 2.2,
};

// ─────────────────────────────────────────────
// Speed → gsap timeScale
// ─────────────────────────────────────────────
const SPEED_SCALE: Record<string, number> = {
  'very slow': 0.15, 'slow': 0.45, 'normal': 1, 'fast': 2, 'very fast': 4.0,
};

// Range → 0..1 multiplier for animation area
const RANGE_SCALE: Record<string, number> = {
  'narrow': 0.15, 'normal': 0.4, 'wide': 0.7, 'full': 1.0,
};

// ─────────────────────────────────────────────
// Procedural Prompt Generator
// ─────────────────────────────────────────────
const RANDOM_PARTS = {
  shapes: ['circle', 'square', 'triangle', 'polygon', 'star', 'heart', 'sphere', 'cube', 'trophy'],
  colors: ['red', 'blue', 'green', 'yellow', 'neon', 'purple', 'orange', 'white', 'pink', 'cyan'],
  anims: ['popIn', 'spin', 'hover', 'bounce', 'pulse', 'wiggle', 'flicker', 'gravityBounce', 'elasticSnap', 'tornado'],
  pos: ['left', 'center', 'right'],
  bgs: ['midnight gradient', 'sunset gradient', 'aurora', 'cyberpunk', 'ocean', 'forest', 'minimal gray'],
};

const generateRandomPrompt = () => {
  const s = RANDOM_PARTS.shapes[Math.floor(Math.random() * RANDOM_PARTS.shapes.length)];
  const c = RANDOM_PARTS.colors[Math.floor(Math.random() * RANDOM_PARTS.colors.length)];
  const a = RANDOM_PARTS.anims[Math.floor(Math.random() * RANDOM_PARTS.anims.length)];
  const p = RANDOM_PARTS.pos[Math.floor(Math.random() * RANDOM_PARTS.pos.length)];
  const b = RANDOM_PARTS.bgs[Math.floor(Math.random() * RANDOM_PARTS.bgs.length)];

  const structures = [
    `A ${c} ${s} with ${a} effect, ${p}`,
    `Large ${c} ${s} doing ${a}, ${b} background`,
    `${s.charAt(0).toUpperCase() + s.slice(1)} ${c} with ${a} on the ${p}`,
    `Minimal ${c} ${s}, ${a} effect, ${b}`
  ];

  return structures[Math.floor(Math.random() * structures.length)];
};

function App() {
  const [prompt, setPrompt] = useState(' ');
  const [dynamicInspirations, setDynamicInspirations] = useState<string[]>([]);
  const [parsedContext, setParsedContext] = useState<ParsedIntent | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [assetStatus, setAssetStatus] = useState('');
  const [engineReady, setEngineReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [exportDuration, setExportDuration] = useState(8); // Default to 8s
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [parseSource, setParseSource] = useState<ParseSource | null>(null);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');

  useEffect(() => {
    localStorage.setItem('gemini_api_key', apiKey);
  }, [apiKey]);


  const pixiAppRef = useRef<PIXI.Application | null>(null);
  const shapeRef = useRef<PIXI.Graphics | null>(null);
  const bgRef = useRef<PIXI.Graphics | null>(null);
  const sceneTimelineRef = useRef<gsap.core.Timeline | null>(null); // Isolated Scene Timeline
  const exporterRef = useRef<ExportManager | null>(null);



  const handleInit = useCallback((app: PIXI.Application) => {
    pixiAppRef.current = app;
  }, []);

  // ─────────────────────────────────────────
  // System Pre-Initialization (Background)
  // ─────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      try {
        if (!exporterRef.current) {
          exporterRef.current = new ExportManager();
        }
        // This will now handle browser mode gracefully
        await exporterRef.current.initFFmpeg();
        console.log('[System] Render Engine Warm & Ready');
      } catch (e) {
        console.warn('[System] Optional Engine Warming Failed (expected in browser):', e);
      } finally {
        setEngineReady(true); // Always set to true so app is usable
      }
    };
    init();

    // Generate inspirations
    setDynamicInspirations([
      generateRandomPrompt(),
      generateRandomPrompt(),
      generateRandomPrompt()
    ]);
  }, []);

  // ─────────────────────────────────────────
  // Background renderer
  // ─────────────────────────────────────────
  const renderBackground = (app: PIXI.Application, bg: BackgroundIntent | null) => {
    // Remove old background
    if (bgRef.current) {
      app.stage.removeChild(bgRef.current);
      bgRef.current.destroy();
      bgRef.current = null;
    }

    if (!bg) {
      // Default transparent dark
      const g = new PIXI.Graphics();
      g.rect(0, 0, 1920, 1080);
      g.fill(0x111118);
      app.stage.addChildAt(g, 0);
      bgRef.current = g;
      return;
    }

    const g = new PIXI.Graphics();

    if (bg.type === 'solid') {
      g.rect(0, 0, 1920, 1080);
      g.fill(bg.colors[0]);
    } else if (bg.type === 'gradient') {
      // Simulate vertical gradient with strips
      const from = bg.colors[0];
      const to = bg.colors[1] ?? 0x000000;
      const strips = 64;
      for (let i = 0; i < strips; i++) {
        const t = i / (strips - 1);
        const r = ((from >> 16) & 0xff) + (((to >> 16) & 0xff) - ((from >> 16) & 0xff)) * t;
        const gv = ((from >> 8) & 0xff) + (((to >> 8) & 0xff) - ((from >> 8) & 0xff)) * t;
        const b = (from & 0xff) + ((to & 0xff) - (from & 0xff)) * t;
        const color = (Math.round(r) << 16) | (Math.round(gv) << 8) | Math.round(b);
        g.rect(0, (1080 / strips) * i, 1920, 1080 / strips + 1);
        g.fill(color);
      }
    } else if (bg.type === 'palette') {
      // Vertical bands
      const count = bg.colors.length;
      const bandW = 1920 / count;
      bg.colors.forEach((c, i) => {
        g.rect(bandW * i, 0, bandW + 1, 1080);
        g.fill(c);
      });
    }

    app.stage.addChildAt(g, 0);
    bgRef.current = g;
  };

  // ─────────────────────────────────────────
  // Render Scene (Single Source of Truth)
  // ─────────────────────────────────────────
  const renderScene = async (intent: ParsedIntent) => {
    if (!pixiAppRef.current) return;
    const app = pixiAppRef.current;

    setIsGenerating(true);
    setAssetStatus('');

    // Kill previous isolated scene timeline
    if (sceneTimelineRef.current) {
      sceneTimelineRef.current.kill();
      sceneTimelineRef.current = null;
    }

    // Create new isolated scene timeline
    const sceneTl = gsap.timeline();
    sceneTimelineRef.current = sceneTl;
    // Remove previous shape(s)
    const stage = app.stage;
    for (let i = stage.children.length - 1; i >= 0; i--) {
      const child = stage.children[i];
      if (child !== bgRef.current) {
        stage.removeChild(child);
        child.destroy({ children: true, texture: false });
      }
    }
    shapeRef.current = null;

    // ── Render background ──
    renderBackground(app, intent.background);

    if (!intent.shape || !intent.color) {
      setIsGenerating(false);
      return;
    }

    const count = intent.count || 1;
    const scale = SIZE_SCALE[intent.size ?? 'normal'] ?? 1;
    const baseR = 80 * scale;

    // ── Spatial Coordinates Math (Phase 5) ──
    const screenW = app.screen.width;
    const screenH = app.screen.height;
    let cx = screenW / 2;
    let cy = screenH / 2;

    const pos = intent.targetPosition || intent.position;
    if (pos === 'left') cx = screenW * 0.25;
    else if (pos === 'right') cx = screenW * 0.75;
    else if (pos === 'top') cy = baseR + 20;
    else if (pos === 'bottom') cy = screenH - baseR - 10;
    else if (pos === 'off-screen') cy = screenH + baseR + 100;

    // Create Main Group Container
    const container = new PIXI.Container();
    container.x = 0;
    container.y = 0;
    container.scale.set(1);
    app.stage.addChild(container);
    shapeRef.current = container as any;

    // ── Asset Loading (for Sprites) ──
    const asset = await loadShapeAsset(intent.shape, (status) => setAssetStatus(status));
    const texture = asset.texture && asset.source !== 'fallback' ? asset.texture : null;

    // ── Create Instances ──
    const colors = (intent as any).colors as string[] || [intent.color || 'white'];
    const shapes = (intent as any).shapes as string[] || [intent.shape || 'circle'];

    for (let i = 0; i < count; i++) {
      let inst: PIXI.Container;
      const activeColor = colors[i % colors.length];
      const activeShape = shapes[i % shapes.length];
      const colorHex = COLOR_HEX[activeColor] ?? 0xffffff;

      // ── Text Support ──
      if (activeShape === 'text' || intent.text) {
        const textStr = intent.text || 'HELLO';
        const style = new PIXI.TextStyle({
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          fontSize: baseR * 1.5,
          fill: colorHex,
          fontWeight: '900',
          dropShadow: {
            alpha: 0.3,
            blur: 10,
            color: '#000000',
            distance: 5,
          }
        });
        const textObj = new PIXI.Text({ text: textStr, style });
        textObj.anchor.set(0.5);
        inst = textObj;
      } else if (texture && activeShape === intent.shape) {
        const sprite = new PIXI.Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.width = baseR * 2;
        sprite.height = baseR * 2;
        sprite.tint = colorHex;
        inst = sprite;
      } else {
        const graphics = new PIXI.Graphics();
        graphics.clear();

        const shape = activeShape;
        if (shape === 'circle' || shape === 'dot') {
          graphics.circle(0, 0, baseR);
        } else if (shape === 'square' || shape === 'rectangle' || shape === 'box') {
          graphics.rect(-baseR, -baseR, baseR * 2, baseR * 2);
        } else if (shape === 'triangle') {
          graphics.poly([
            0, -baseR * 1.1,
            baseR * Math.cos(Math.PI / 6) * 1.1, baseR * Math.sin(Math.PI / 6) * 1.1,
            -baseR * Math.cos(Math.PI / 6) * 1.1, baseR * Math.sin(Math.PI / 6) * 1.1,
          ]);
        } else if (shape === 'polygon' || shape === 'hexagon') {
          const pts: number[] = [];
          for (let k = 0; k < 6; k++) {
            const angle = (Math.PI / 3) * k - Math.PI / 2;
            pts.push(Math.cos(angle) * baseR, Math.sin(angle) * baseR);
          }
          graphics.poly(pts);
        } else if (shape === 'star') {
          const innerR = baseR * 0.4;
          const outerR = baseR;
          const pts: number[] = [];
          for (let k = 0; k < 10; k++) {
            const r = k % 2 === 0 ? outerR : innerR;
            const angle = (Math.PI / 5) * k - Math.PI / 2;
            pts.push(Math.cos(angle) * r, Math.sin(angle) * r);
          }
          graphics.poly(pts);
        } else if (shape === 'heart') {
          const r = baseR * 0.8;
          graphics.moveTo(0, r * 0.3);
          graphics.bezierCurveTo(-r * 1.5, -r * 0.5, -r * 0.5, -r * 1.5, 0, -r * 0.5);
          graphics.bezierCurveTo(r * 0.5, -r * 1.5, r * 1.5, -r * 0.5, 0, r * 0.3);
        } else {
          graphics.rect(-baseR, -baseR, baseR * 2, baseR * 2);
        }
        graphics.fill(colorHex);
        inst = graphics;
      }

      // Individual initial placement
      inst.x = 0;
      inst.y = 0;
      container.addChild(inst);
    }

    // ── Apply Layout Logic ──
    const layout = intent.layout || 'single';
    const rangeVal = RANGE_SCALE[intent.range ?? 'normal'] ?? 0.4;
    const boundaryW = 1920 * rangeVal;
    const boundaryH = 1080 * rangeVal;

    const children = container.children as PIXI.Container[];

    // ── Boundary Safety for Layouts (Phase 5 fix) ──
    let layoutCx = cx;
    let layoutCy = cy;
    if (intent.boundary === 'contained') {
      const sW = pixiAppRef.current?.screen.width ?? 1920;
      const sH = pixiAppRef.current?.screen.height ?? 1080;
      if (count > 1) {
        // For multi-object layouts, clamp the GROUP center so the boundary box fits on screen
        const margin = baseR + 20;
        layoutCx = Math.max(boundaryW / 2 + margin, Math.min(sW - boundaryW / 2 - margin, cx));
        layoutCy = Math.max(boundaryH / 2 + margin, Math.min(sH - boundaryH / 2 - margin, cy));
      } else {
        // For single objects, just ensure the object itself is on screen
        layoutCx = Math.max(baseR, Math.min(sW - baseR, cx));
        layoutCy = Math.max(baseR, Math.min(sH - baseR, cy));
      }
    }

    if (layout === 'scatter') {
      children.forEach((child, i) => {
        const sX = Math.sin(i * 12.9898) * 43758.5453123 % 1;
        const sY = Math.sin(i * 78.233) * 43758.5453123 % 1;
        child.x = layoutCx + sX * (boundaryW / 2); // Half-extent
        child.y = layoutCy + sY * (boundaryH / 2);
      });
    } else if (layout === 'grid') {
      const perRow = Math.ceil(Math.sqrt(count));
      const spacingX = boundaryW / perRow;
      const spacingY = boundaryH / perRow;
      children.forEach((child, i) => {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        child.x = (layoutCx - boundaryW / 2) + col * spacingX + spacingX / 2;
        child.y = (layoutCy - boundaryH / 2) + row * spacingY + spacingY / 2;
      });
    } else if (layout === 'spiral') {
      const spread = 250 * rangeVal;
      children.forEach((child, i) => {
        const angle = 0.5 * i;
        const radius = spread * Math.sqrt(i);
        child.x = layoutCx + Math.cos(angle) * radius;
        child.y = layoutCy + Math.sin(angle) * radius;
      });
    } else if (layout === 'row') {
      const spacing = boundaryW / Math.max(1, count - 1);
      children.forEach((child, i) => {
        child.x = (layoutCx - boundaryW / 2) + i * spacing;
        child.y = layoutCy;
      });
    } else {
      // Single / default
      if (count > 1) {
        children.forEach((c, i) => {
          c.x = layoutCx + (i - (count - 1) / 2) * 20;
          c.y = layoutCy;
        });
      } else {
        children.forEach(c => { c.x = layoutCx; c.y = layoutCy; });
      }
    }

    // ── Animation ──
    if (intent.animation && container) {
      const animKey = intent.animation;
      const speed = SPEED_SCALE[intent.speed ?? 'normal'] ?? 1;
      const rangeVal = RANGE_SCALE[intent.range ?? 'normal'] ?? 0.4;

      const canvasW = Math.max(1, pixiAppRef.current?.screen.width ?? 1920);
      const canvasH = Math.max(1, pixiAppRef.current?.screen.height ?? 1080);
      const isContained = intent.boundary === 'contained';

      if (count > 1) {
        children.forEach((child, i) => {
          const anim = playAnimation(animKey, {
            target: child,
            originX: child.x,
            originY: child.y,
            range: rangeVal / 2,
            canvasWidth: canvasW,
            canvasHeight: canvasH,
            contained: isContained
          });
          if (anim) {
            sceneTl.add(anim, i * 0.05 / speed); // Stagger on isolated timeline
          }
        });
      } else {
        // For single objects, target the CHILD directly (not the container).
        // The child already has correct world coords from the layout step.
        // Targeting the container would double-count: visual = container.pos + child.pos.
        const singleTarget = children[0] || container;
        const anim = playAnimation(animKey, {
          target: singleTarget,
          originX: singleTarget.x,
          originY: singleTarget.y,
          range: rangeVal,
          canvasWidth: canvasW,
          canvasHeight: canvasH,
          contained: isContained
        });
        if (anim) {
          sceneTl.add(anim, 0);
        }
      }
      sceneTl.timeScale(speed);
    }

    setIsGenerating(false);
    setIsPlaying(true);
  };

  /** Show a self-dismissing toast for 4 seconds. */
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleGenerate = async () => {
    if (aiThinking || isGenerating) return;
    setAiThinking(true);
    setParseSource(null);

    const result = await parseWithAI(prompt, apiKey, (msg) => setAssetStatus(msg));

    setAiThinking(false);
    setParseSource(result.source);

    if (result.error && result.source === 'nlp-fallback') {
      showToast(`⚠ AI unavailable — using keyword parser`);
    }

    // Unknown-intent guard (applies to both AI and NLP fallback)
    const intent = result.intent;
    const hasShape = !!intent.shape;
    const hasAnim  = !!intent.animation;
    const hasColor = !!intent.color;
    if (!hasShape && !hasAnim && !hasColor) {
      const msg = `Unrecognized command intent: "${prompt.trim()}"`;
      console.warn('[Parser]', msg);
      showToast(msg);
    }

    setParsedContext(intent);
    renderScene(intent);
  };

  const handlePropertyChange = (key: keyof ParsedIntent, value: any) => {
    if (!parsedContext) return;
    const newIntent = { ...parsedContext, [key]: value };
    setParsedContext(newIntent);
    renderScene(newIntent);
  };

  // ─────────────────────────────────────────
  // Reset
  // ─────────────────────────────────────────
  const handleReset = () => {
    setPrompt(' ');
    setParsedContext(null);
    if (pixiAppRef.current) {
      if (sceneTimelineRef.current) {
        sceneTimelineRef.current.kill();
        sceneTimelineRef.current = null;
      }
      if (shapeRef.current) {
        gsap.killTweensOf(shapeRef.current);
        pixiAppRef.current.stage.removeChild(shapeRef.current);
        shapeRef.current.destroy({ children: true });
        shapeRef.current = null;
      }
      if (bgRef.current) {
        pixiAppRef.current.stage.removeChild(bgRef.current);
        bgRef.current.destroy();
        bgRef.current = null;
      }
      // Re-render default bg
      renderBackground(pixiAppRef.current, null);
    }
  };

  // ─────────────────────────────────────────
  // Playback Controls
  // ─────────────────────────────────────────
  const togglePlay = () => {
    if (!sceneTimelineRef.current) return;
    if (isPlaying) {
      sceneTimelineRef.current.pause();
    } else {
      sceneTimelineRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const restartPlay = () => {
    if (sceneTimelineRef.current) sceneTimelineRef.current.restart();
    setIsPlaying(true);
  };



  // ─────────────────────────────────────────
  // Export
  // ─────────────────────────────────────────
  const handleExport = async () => {
    if (!pixiAppRef.current || !shapeRef.current || !sceneTimelineRef.current) return;
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus('Preparing Render Engine...');

    const sceneTl = sceneTimelineRef.current;

    if (!exporterRef.current) exporterRef.current = new ExportManager();
    await exporterRef.current.initFFmpeg();
    setEngineReady(true);

    const app = pixiAppRef.current;
    const fps = 60;
    const durationSeconds = exportDuration;
    const totalFrames = durationSeconds * fps;

    setExportStatus('Capturing Frames...');

    // Deterministic Capture: Pause and manual seek
    sceneTl.pause();
    sceneTl.restart();
    setIsPlaying(false);

    exporterRef.current.startCapture();

    // Stage 1: Frame-Perfect Canvas Capture
    for (let frame = 0; frame <= totalFrames; frame++) {
      const time = frame / fps;
      sceneTl.seek(time);

      // Explicitly render the stage for this frame
      app.renderer.render(app.stage);

      // 🔥 CRITICAL: Wait for capture to finish before moving to next frame
      // This ensures 100% frame perfection and no race conditions
      await exporterRef.current.captureFrame(app.canvas);

      if (frame % 10 === 0) {
        setExportProgress(Math.floor((frame / totalFrames) * 50));
      }
    }

    setExportStatus('Encoding Video...');

    // Stage 2: Native FFmpeg Encode
    const mp4Blob = await exporterRef.current.finalizeExport((p: number) => {
      setExportProgress(50 + Math.floor(p / 2));
    });

    setExportProgress(100);
    setExportStatus('Download Ready!');

    const url = URL.createObjectURL(mp4Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `motion_composition_${Date.now()}.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    sceneTl.play();
    setIsPlaying(true);
    setIsExporting(false);
  };

  // ─────────────────────────────────────────
  // Keyboard shortcut: Ctrl+Enter to generate
  // ─────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleGenerate();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // ═══════════════════════════════════════════
  //  R E N D E R
  // ═══════════════════════════════════════════
  return (
    <div className="h-screen w-full flex bg-[#09090b] text-zinc-100 overflow-hidden font-sans selection:bg-indigo-500/30">
      {/* ── LEFT PANEL ── */}
      <div className="w-[300px] min-w-[300px] border-r border-[#1e1e24] bg-[#0c0c0e] flex flex-col shadow-2xl z-10">
        {/* Header */}
        <div className="px-6 pt-7 pb-5 border-b border-[#1e1e24] bg-gradient-to-b from-black/20 to-transparent">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 via-purple-600 to-violet-700 rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(99,102,241,0.25)] border border-indigo-400/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-[17px] font-bold tracking-tight text-zinc-100">
                Project Motion
              </h1>
              <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-[0.25em]">
                Motion Graphics Engine
              </p>
            </div>
          </div>
        </div>

        {/* Prompt Section */}
        <div className="flex-1 p-6 space-y-6 overflow-y-auto custom-scrollbar">
          <div className="space-y-3">
            <label className="text-[11px] font-semibold text-zinc-400 flex items-center space-x-2">
              <Wand2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Motion Prompt</span>
              <span className="ml-auto px-1.5 py-0.5 rounded bg-zinc-800/60 text-zinc-500 text-[9px] font-mono border border-zinc-700/50">Ctrl+Enter</span>
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={isExporting}
              className="w-full h-32 bg-[#121214] border border-[#27272a] rounded-xl p-4 text-[#e4e4e7] placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/60 transition-all resize-none shadow-inner text-[13px] leading-relaxed"
              placeholder="E.g., A big blue triangle orbiting with sunset gradient bg..."
            />
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-2">
            <button
              onClick={handleGenerate}
              disabled={isExporting || isGenerating || aiThinking}
              className="flex-1 py-3 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 active:scale-[0.98] text-white rounded-xl font-semibold transition-all flex items-center justify-center space-x-2 shadow-[0_0_15px_rgba(99,102,241,0.2)] border border-indigo-500/30 disabled:opacity-50"
            >
              {aiThinking ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-300 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-violet-200" />
                  </span>
                  <span className="text-violet-100">AI is thinking…</span>
                </>
              ) : isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-200" />
                  <span>Rendering...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white text-white drop-shadow-md" />
                  <span>Generate</span>
                </>
              )}
            </button>
            <button
              onClick={handleReset}
              disabled={isExporting}
              className="px-4 py-3 bg-[#18181b] hover:bg-[#27272a] active:scale-[0.98] text-zinc-400 hover:text-zinc-200 rounded-xl transition-all border border-[#27272a] shadow-sm"
              title="Reset configuration"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Parse source badge — shows which parser was used */}
          {parseSource && (
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold w-fit border ${
              parseSource === 'ai'
                ? 'bg-violet-500/10 border-violet-500/30 text-violet-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}>
              <div className={`w-1.5 h-1.5 rounded-full ${parseSource === 'ai' ? 'bg-violet-400' : 'bg-amber-400'}`} />
              {parseSource === 'ai' ? '✦ Gemini AI' : '⚙ NLP Fallback'}
            </div>
          )}

          {/* Inspiration as Premium Chips */}
          <div className="space-y-3 pt-2">
            <label className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest flex items-center space-x-2">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              <span>Inspiration</span>
            </label>
            <div className="flex flex-col gap-1.5">
              {dynamicInspirations.map((s, i) => (
                <button
                  key={i}
                  onClick={() => setPrompt(s)}
                  className="text-[10px] text-left px-3 py-1.5 bg-[#18181b] hover:bg-indigo-500/10 border border-[#27272a] hover:border-indigo-500/30 rounded-lg text-zinc-500 hover:text-indigo-300 transition-all truncate font-medium group flex items-center justify-between"
                  title={s}
                >
                  <span className="truncate">{s}</span>
                  <Wand2 className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 ml-2" />
                </button>
              ))}
              <button
                onClick={() => setDynamicInspirations([generateRandomPrompt(), generateRandomPrompt(), generateRandomPrompt()])}
                className="text-[9px] font-bold text-zinc-600 hover:text-indigo-400 mt-1 self-start transition-colors flex items-center space-x-1"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Shuffle Ideas</span>
              </button>
            </div>
          </div>
        </div>

        {/* Export Section */}
        <div className="p-6 pt-5 border-t border-[#1e1e24] bg-black/10">
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
                Export Options
              </label>
              <select
                disabled={isExporting}
                value={exportDuration}
                onChange={(e) => setExportDuration(Number(e.target.value))}
                className="bg-[#18181b] border border-[#27272a] rounded px-2 py-0.5 text-[11px] text-zinc-300 focus:outline-none cursor-pointer font-medium"
              >
                <option value={3}>3 Seconds</option>
                <option value={8}>8 Seconds</option>
                <option value={10}>10 Seconds</option>
              </select>
            </div>

            {!isExporting ? (
              <button
                onClick={handleExport}
                className="w-full py-2.5 bg-[#18181b] hover:bg-[#27272a] text-zinc-300 rounded-lg font-semibold transition-all flex items-center justify-center space-x-2 border border-[#27272a] hover:border-zinc-600 text-[13px]"
              >
                <Download className="w-4 h-4 text-zinc-400" />
                <span>Export MP4</span>
              </button>
            ) : (
              <div className="p-3 bg-indigo-500/10 border border-indigo-500/30 rounded-lg space-y-3">
                <div className="flex items-center space-x-2 text-indigo-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="text-[11px] font-semibold tracking-wide">{exportStatus}</span>
                </div>
                <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-indigo-500 to-violet-400 rounded-full transition-all duration-300 relative overflow-hidden"
                    style={{ width: `${exportProgress}%` }}
                  >
                    <div className="absolute inset-0 bg-white/20 animate-pulse" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── CENTER PANEL (Canvas + Playback) ── */}
      <div className="flex-1 bg-[#09090b] flex flex-col items-center justify-center relative overflow-hidden p-8">
        {/* Subtle grid backdrop */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMSIgY3k9IjEiIHI9IjEiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4wMykiLz48L3N2Zz4=')] opacity-50 z-0 mask-radial-fade" />

        {/* AI Settings (API Key Input) */}
        <div className="w-full max-w-5xl flex justify-end mb-3 z-10 px-1">
          <div className="bg-[#121214] border border-[#27272a] px-3 py-1.5 rounded-xl flex items-center space-x-2 shadow-lg focus-within:border-amber-500/50 focus-within:ring-1 focus-within:ring-amber-500/20 transition-all">
            <Key className="w-3.5 h-3.5 text-amber-400" />
            <input
              type="password"
              placeholder="Enter Gemini API Key..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="bg-transparent border-none text-[11px] text-zinc-300 focus:outline-none font-mono w-56 placeholder-zinc-600"
            />
          </div>
        </div>

        {/* Playback & Viewport Stats */}
        <div className="w-full max-w-5xl flex justify-between items-end mb-4 z-10 px-1">
          <div className="flex items-center space-x-3">
            <div className="flex bg-[#121214] border border-[#27272a] rounded-xl p-1 shadow-2xl">
              <button
                onClick={restartPlay}
                className="p-2 hover:bg-[#27272a] rounded-lg text-zinc-400 hover:text-white transition-all active:scale-90"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                className={`p-2 rounded-lg transition-all active:scale-95 mx-0.5 ${isPlaying ? 'bg-indigo-500/10 text-indigo-400' : 'hover:bg-[#27272a] text-zinc-400 hover:text-white'}`}
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
            </div>
            <div className="flex flex-col">
              <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest leading-none mb-1">Status</span>
              <div className="flex items-center space-x-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isPlaying ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-700'}`} />
                <span className="text-[11px] font-mono text-zinc-400 font-bold uppercase tracking-tight">
                  {isPlaying ? 'Live' : 'Paused'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex space-x-2">
            <div className="bg-[#121214] border border-[#27272a] px-3 py-1.5 rounded-xl flex items-center space-x-2 shadow-lg">
              <Video className="w-3.5 h-3.5 text-zinc-500" />
              <span className="text-[11px] font-mono text-zinc-400 font-bold">1920×1080</span>
            </div>
            <div className="bg-[#121214] border border-[#27272a] px-3 py-1.5 rounded-xl flex items-center space-x-2 shadow-lg">
              <Gauge className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-[11px] font-mono text-emerald-400 font-bold">60 FPS</span>
            </div>
          </div>
        </div>

        {/* Canvas Wrapper */}
        <div className="relative w-full aspect-video max-w-5xl z-10 rounded-2xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.6)] border border-[#27272a] group">
          <PixiCanvas onInit={handleInit} />

          {/* Internal Overlay (Optional status messages) */}
          {assetStatus && (
            <div className="absolute top-4 left-4 px-3 py-1.5 bg-black/60 backdrop-blur-md rounded-lg border border-white/10 text-[10px] text-zinc-300 font-medium flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping" />
              <span>{assetStatus}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Unknown-prompt Toast (fixed top-centre) ── */}
      {toastMsg && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 bg-[#1c1c1f]/95 border border-amber-500/40 rounded-xl shadow-2xl backdrop-blur-md animate-fadeIn">
          <div className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
          <span className="text-[12px] text-amber-300 font-mono font-medium max-w-[480px] truncate">
            {toastMsg}
          </span>
        </div>
      )}

      {/* ── RIGHT PANEL (Properties Inspector) ── */}
      {parsedContext && (
        <div className="w-[300px] min-w-[300px] border-l border-[#1e1e24] bg-[#0c0c0e] flex flex-col shadow-2xl z-10">
          <div className="px-6 py-5 border-b border-[#1e1e24] flex items-center space-x-2 bg-gradient-to-b from-black/20 to-transparent">
            <SlidersHorizontal className="w-4 h-4 text-zinc-400" />
            <h3 className="text-[11px] font-bold text-zinc-300 uppercase tracking-widest">
              Inspector
            </h3>
          </div>

          <div className="flex-1 p-6 overflow-y-auto space-y-8 custom-scrollbar">

            {/* COLOR & SHAPE */}
            <div className="space-y-5">
              <div className="flex items-center space-x-2 mb-1">
                <Palette className="w-3.5 h-3.5 text-pink-400" />
                <h4 className="text-[11px] font-bold text-zinc-200">Appearance</h4>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Shape Base</label>
                <select
                  value={parsedContext.shape || ''}
                  onChange={(e) => handlePropertyChange('shape', e.target.value)}
                  className="w-full bg-[#18181b] border border-[#27272a] rounded-lg px-3 py-2 text-[13px] text-zinc-200 focus:border-indigo-500 hover:border-zinc-600 focus:outline-none transition-colors appearance-none cursor-pointer font-medium"
                >
                  {['circle', 'square', 'triangle', 'polygon', 'star', 'heart', 'text'].map(k => <option key={k} value={k}>{k.charAt(0).toUpperCase() + k.slice(1)}</option>)}
                  {parsedContext.shape && !['circle', 'square', 'triangle', 'polygon', 'star', 'heart', 'text'].includes(parsedContext.shape) && (
                    <option value={parsedContext.shape}>{parsedContext.shape.charAt(0).toUpperCase() + parsedContext.shape.slice(1)} (Custom)</option>
                  )}
                </select>
              </div>

              {parsedContext.text !== undefined && (
                <div className="space-y-2">
                  <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Content</label>
                  <input
                    value={parsedContext.text}
                    onChange={(e) => handlePropertyChange('text', e.target.value)}
                    className="w-full bg-[#18181b] border border-[#27272a] rounded-lg px-3 py-2 text-[13px] text-zinc-200 focus:border-indigo-500 outline-none"
                    placeholder="Enter text..."
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Fill Color</label>
                  <span className="text-[10px] text-zinc-400 capitalize">{parsedContext.color}</span>
                </div>
                {/* Visual Custom Color Picker */}
                <div className="grid grid-cols-6 gap-2">
                  {Object.keys(COLOR_HEX).map(c => {
                    const hex = '#' + COLOR_HEX[c].toString(16).padStart(6, '0');
                    const isActive = parsedContext.color === c;
                    return (
                      <button
                        key={c}
                        onClick={() => handlePropertyChange('color', c)}
                        title={c}
                        className={`w-full aspect-square rounded-full transition-all ${isActive ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0c0c0e] scale-110' : 'hover:scale-110 opacity-70 hover:opacity-100'}`}
                        style={{ backgroundColor: hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <hr className="border-[#1e1e24]" />

            {/* COMPOSITION (Swarm) */}
            <div className="space-y-5">
              <div className="flex items-center space-x-2 mb-1">
                <Maximize className="w-3.5 h-3.5 text-amber-400" />
                <h4 className="text-[11px] font-bold text-zinc-200">Composition</h4>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Quantity</label>
                  <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-md border border-amber-400/20">
                    {parsedContext.count} Shapes
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="100"
                  step="1"
                  value={parsedContext.count}
                  onChange={(e) => handlePropertyChange('count', parseInt(e.target.value))}
                  className="w-full accent-amber-500 h-1.5 bg-[#27272a] rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Layout Style</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {['single', 'scatter', 'grid', 'spiral', 'row'].map(l => (
                    <button
                      key={l}
                      onClick={() => handlePropertyChange('layout', l)}
                      className={`text-[10px] py-1.5 font-bold uppercase tracking-wider rounded-md border transition-all ${parsedContext.layout === l
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-[#121214] text-zinc-600 border-[#27272a] hover:text-zinc-400'
                        }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <hr className="border-[#1e1e24]" />

            {/* ANIMATION & SPEED */}
            <div className="space-y-5">
              <div className="flex items-center space-x-2 mb-1">
                <Activity className="w-3.5 h-3.5 text-indigo-400" />
                <h4 className="text-[11px] font-bold text-zinc-200">Motion</h4>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Animation Preset</label>
                <div className="relative">
                  <select
                    value={parsedContext.animation || ''}
                    onChange={(e) => handlePropertyChange('animation', e.target.value)}
                    className="w-full bg-[#18181b] border border-[#27272a] rounded-lg pl-3 pr-8 py-2 text-[13px] text-indigo-300 focus:border-indigo-500 hover:border-zinc-600 focus:outline-none transition-colors appearance-none cursor-pointer font-medium"
                  >
                    <option value="">No Animation</option>
                    <optgroup label="Entrances">
                      {['popIn', 'slideFromLeft', 'slideFromTop', 'fadeIn'].map(k => <option key={k} value={k}>{k}</option>)}
                    </optgroup>
                    <optgroup label="Loops & Emphasis">
                      {['spin', 'hover', 'bounce', 'pulse', 'wiggle', 'flicker', 'heartbeat'].map(k => <option key={k} value={k}>{k}</option>)}
                    </optgroup>
                    <optgroup label="Physics">
                      {['gravityBounce', 'elasticSnap', 'rubberBand', 'tornado', 'meteor', 'figure8'].map(k => <option key={k} value={k}>{k}</option>)}
                    </optgroup>
                  </select>
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                    <Activity className="w-4 h-4 text-zinc-600" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Playback Speed</label>
                {/* Segmented Control for Speed */}
                <div className="flex bg-[#121214] p-1 rounded-lg border border-[#27272a]">
                  {Object.keys(SPEED_SCALE).map(speed => (
                    <button
                      key={speed}
                      onClick={() => handlePropertyChange('speed', speed)}
                      className={`flex-1 text-[10px] py-1.5 font-bold uppercase tracking-wider rounded-md transition-all ${parsedContext.speed === speed
                        ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-400'
                        }`}
                    >
                      {speed.replace('very ', 'v.')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Range Factor</label>
                  <span className="text-[10px] font-bold text-indigo-400 capitalize bg-indigo-400/10 px-2 py-0.5 rounded-md border border-indigo-400/20">
                    {parsedContext.range || 'normal'}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={Object.keys(RANGE_SCALE).length - 1}
                  step="1"
                  value={Object.keys(RANGE_SCALE).indexOf(parsedContext.range || 'normal')}
                  onChange={(e) => {
                    const keys = Object.keys(RANGE_SCALE);
                    handlePropertyChange('range', keys[parseInt(e.target.value)] || 'normal');
                  }}
                  className="w-full accent-indigo-500 h-1.5 bg-[#27272a] rounded-lg appearance-none cursor-pointer"
                />
                <div className="flex justify-between px-0.5 text-[8px] text-zinc-600 font-bold uppercase tracking-widest">
                  <span>Narrow</span>
                  <span>Full</span>
                </div>
              </div>
            </div>

            <hr className="border-[#1e1e24]" />

            {/* TRANSFORM */}
            <div className="space-y-5">
              <div className="flex items-center space-x-2 mb-1">
                <Maximize className="w-3.5 h-3.5 text-emerald-400" />
                <h4 className="text-[11px] font-bold text-zinc-200">Transform</h4>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Scale Size</label>
                {/* Segmented Control for Size */}
                <div className="flex bg-[#121214] p-1 rounded-lg border border-[#27272a] flex-wrap gap-y-1">
                  {Object.keys(SIZE_SCALE).map(size => (
                    <button
                      key={size}
                      onClick={() => handlePropertyChange('size', size)}
                      className={`flex-1 min-w-[30%] text-[10px] py-1.5 font-bold uppercase tracking-wider rounded-md transition-all ${parsedContext.size === size
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'text-zinc-600 hover:text-zinc-400'
                        }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">Origin Position</label>
                {/* Segmented Control for Position */}
                <div className="flex bg-[#121214] p-1 rounded-lg border border-[#27272a]">
                  {['left', 'center', 'right'].map(pos => (
                    <button
                      key={pos}
                      onClick={() => handlePropertyChange('position', pos)}
                      className={`flex-1 text-[10px] py-1.5 font-bold uppercase tracking-wider rounded-md transition-all ${parsedContext.position === pos
                        ? 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-400'
                        }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* Status Footer */}
          <div className="px-6 py-4 border-t border-[#1e1e24] bg-black/20 flex flex-col space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest">Asset</span>
              <span className="text-[10px] text-emerald-400/80 font-medium font-mono">{assetStatus || 'Awaiting'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest">Engine</span>
              <span className={`font-medium text-[10px] font-mono flex items-center space-x-1.5 ${engineReady ? 'text-emerald-400' : 'text-amber-400'}`}>
                <div className={`w-1.5 h-1.5 rounded-full ${engineReady ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 animate-pulse'}`} />
                <span>{engineReady ? 'ONLINE' : 'WARMING...'}</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
