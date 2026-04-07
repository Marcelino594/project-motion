import * as PIXI from 'pixi.js';
import gsap from 'gsap';

// ─────────────────────────────────────────────
// Shared Logic & Exports
// ─────────────────────────────────────────────
export { gsap };

// ─────────────────────────────────────────────
// Scene & Parser Types
// ─────────────────────────────────────────────

export type BackgroundIntent = {
  type: 'solid' | 'gradient' | 'palette';
  /** For solid: single hex. For gradient: [from, to]. For palette: array of hex. */
  colors: number[];
  /** gradient angle (degrees), default 180 (top→bottom) */
  angle?: number;
};

export type ParsedIntent = {
  shape: string | null;
  color: string | null;
  animation: string | null;
  position: string | null;
  size: string | null;
  speed: string | null;
  range: string | null;        
  background: BackgroundIntent | null;
  count: number;
  layout: 'single' | 'scatter' | 'grid' | 'spiral' | 'row';
  text?: string;
  colors?: string[];           
  shapes?: string[];           
  boundary?: 'contained' | 'off-screen';  // Added for Spatial Awareness
  targetPosition?: string | null;        // Re-using or extending for precise spatial targets
};

// ─────────────────────────────────────────────
// Animation Registry Types
// ─────────────────────────────────────────────

export type AnimationContext = {
  target: PIXI.Container;
  originX: number;
  originY: number;
  /** 0..1 multiplier for how much of the canvas the animation covers */
  range: number;
  // Boundary awareness
  canvasWidth: number;
  canvasHeight: number;
  contained?: boolean;
};

export type AnimationPreset = (ctx: AnimationContext) => gsap.core.Animation;
