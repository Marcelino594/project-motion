import gsap from 'gsap';
import * as PIXI from 'pixi.js';

import { AnimationContext, AnimationPreset } from './types';

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────
const W = 1920;
const H = 1080;
const PI = Math.PI;
const TAU = PI * 2;

// ─────────────────────────────────────────────
// Kill helper
// ─────────────────────────────────────────────
function kill(t: PIXI.Container) {
  gsap.killTweensOf(t);
  gsap.killTweensOf(t.scale);
  gsap.killTweensOf(t.position);
  gsap.killTweensOf(t.skew);
}

// ═══════════════════════════════════════════════
//  I N T R O   M O T I O N S
// ═══════════════════════════════════════════════

const popIn: AnimationPreset = ({ target }) => {
  const sX = target.scale.x || 1.0;
  const sY = target.scale.y || 1.0;
  kill(target);
  target.scale.set(0, 0);
  const tl = gsap.timeline();
  tl.to(target.scale, { x: sX, y: sY, duration: 1, ease: 'elastic.out(1, 0.3)' });
  // Secondary subtle breathe
  tl.to(target.scale, { x: sX * 1.05, y: sY * 1.05, duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

const slideFromLeft: AnimationPreset = ({ target, originX }) => {
  kill(target);
  target.x = -300;
  const tl = gsap.timeline();
  tl.to(target, { x: originX, duration: 1.2, ease: 'power3.out' });
  tl.to(target, { y: "+=15", duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

const slideFromRight: AnimationPreset = ({ target, originX }) => {
  kill(target);
  target.x = W + 300;
  const tl = gsap.timeline();
  tl.to(target, { x: originX, duration: 1.2, ease: 'power3.out' });
  tl.to(target, { y: "+=15", duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

const slideFromTop: AnimationPreset = (ctx) => {
  const { target, originY, canvasHeight, contained } = ctx;
  kill(target);
  
  const radius = target.height / 2;
  const cageY = gsap.utils.clamp(radius, canvasHeight - radius);
  const modifiers = contained ? {
    y: (val: any) => cageY(parseFloat(val))
  } : undefined;

  target.y = -300;
  const tl = gsap.timeline();
  tl.to(target, { y: originY, duration: 1.2, ease: 'power3.out', modifiers });
  tl.to(target, { x: "+=15", duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut', modifiers });
  return tl;
};

const slideFromBottom: AnimationPreset = ({ target, originY }) => {
  kill(target);
  target.y = H + 300;
  const tl = gsap.timeline();
  tl.to(target, { y: originY, duration: 1.2, ease: 'power3.out' });
  tl.to(target, { x: "+=15", duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

const fadeIn: AnimationPreset = ({ target }) => {
  kill(target);
  target.alpha = 0;
  const tl = gsap.timeline();
  tl.to(target, { alpha: 1, duration: 1.5, ease: 'power2.out' });
  tl.to(target.scale, { x: "*=1.03", y: "*=1.03", duration: 2.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

// ═══════════════════════════════════════════════
//  L O O P I N G   M O T I O N S
// ═══════════════════════════════════════════════

const spin: AnimationPreset = ({ target }) => {
  kill(target);
  return gsap.to(target, { rotation: TAU, duration: 3, repeat: -1, ease: 'none' });
};

const hover: AnimationPreset = ({ target, originY, range }) => {
  kill(target);
  const dist = 20 + 80 * range; // Clamped
  return gsap.to(target, {
    y: originY - dist, duration: 1.6,
    yoyo: true, repeat: -1, ease: 'sine.inOut',
  });
};

const bounce: AnimationPreset = (ctx) => {
  const { target, originY, range, canvasWidth, canvasHeight, contained } = ctx;
  kill(target);
  
  const widthRadius = target.width / 2;
  const heightRadius = target.height / 2;
  const cageX = gsap.utils.clamp(widthRadius, canvasWidth - widthRadius);
  const cageY = gsap.utils.clamp(heightRadius, canvasHeight - heightRadius);
  
  const modifiers = contained ? {
    x: (val: any) => {
      const n = typeof val === 'string' ? parseFloat(val) : val;
      return cageX(n);
    },
    y: (val: any) => {
      const n = typeof val === 'string' ? parseFloat(val) : val;
      return cageY(n);
    }
  } : undefined;

  const dist = 40 + 120 * range; 
  return gsap.to(target, {
    y: originY - dist, 
    duration: 0.6,
    yoyo: true, 
    repeat: -1, 
    ease: 'power1.in',
    modifiers
  });
};

const pulse: AnimationPreset = ({ target }) => {
  const sX = target.scale.x;
  const sY = target.scale.y;
  kill(target);
  return gsap.to(target.scale, {
    x: sX * 1.12, y: sY * 1.12, duration: 0.8,
    yoyo: true, repeat: -1, ease: 'power2.inOut',
  });
};

const wiggle: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const tl = gsap.timeline({ repeat: -1 });
  const r = 4 + 20 * range; // Clamped
  const rotR = 0.03 + 0.08 * range; // Clamped
  for (let i = 0; i < 8; i++) {
    tl.to(target, {
      x: originX + (Math.random() * 2 - 1) * r,
      y: originY + (Math.random() * 2 - 1) * r,
      rotation: (Math.random() * 2 - 1) * rotR,
      duration: 0.1, ease: 'none',
    });
  }
  tl.to(target, { x: originX, y: originY, rotation: 0, duration: 0.1, ease: 'none' });
  return tl;
};

const flicker: AnimationPreset = ({ target }) => {
  kill(target);
  const tl = gsap.timeline({ repeat: -1 });
  [0.15, 1, 0.4, 1, 0.1, 1, 0.7, 1, 0.2, 1].forEach((a) =>
    tl.to(target, { alpha: a, duration: 0.08, ease: 'none' })
  );
  return tl;
};

const slide: AnimationPreset = ({ target, originX, range }) => {
  kill(target);
  const dist = 50 + 200 * range; // Clamped
  return gsap.to(target, {
    x: originX + dist, duration: 2.0,
    yoyo: true, repeat: -1, ease: 'power1.inOut',
  });
};

const fade: AnimationPreset = ({ target }) => {
  kill(target);
  return gsap.to(target, {
    alpha: 0.3, duration: 1.2,
    yoyo: true, repeat: -1, ease: 'sine.inOut',
  });
};

// ═══════════════════════════════════════════════
//  P H Y S I C S  &  M A T H   M O T I O N S
// ═══════════════════════════════════════════════

const gravityBounce: AnimationPreset = (ctx) => {
  const { target, originY, range, canvasWidth, canvasHeight, contained } = ctx;
  kill(target);
  
  // Defensive check for zero dimensions
  const widthRadius = Math.max(1, target.width / 2);
  const heightRadius = Math.max(1, target.height / 2);
  
  // Defensive Clamping: Ensure min < max and use fallbacks
  const safeW = Math.max(widthRadius * 2 + 10, canvasWidth || 1920);
  const safeH = Math.max(heightRadius * 2 + 10, canvasHeight || 1080);
  
  const cageX = gsap.utils.clamp(widthRadius, safeW - widthRadius);
  const cageY = gsap.utils.clamp(heightRadius, safeH - heightRadius);
  
  const modifiers = contained ? {
    x: (val: any) => {
      const n = typeof val === 'string' ? parseFloat(val) : val;
      return isNaN(n) ? target.x : cageX(n);
    },
    y: (val: any) => {
      const n = typeof val === 'string' ? parseFloat(val) : val;
      return isNaN(n) ? target.y : cageY(n);
    }
  } : undefined;

  const ground = isNaN(originY) ? safeH / 2 : originY;
  const tl = gsap.timeline({ repeat: -1 });
  let height = 80 + 250 * (isNaN(range) ? 0.4 : range); 
  const restitution = 0.6;

  for (let i = 0; i < 5; i++) {
    const dur = Math.max(0.01, 0.4 * (height / 200));
    if (i === 0) {
      target.y = ground - height;
      tl.to(target, { y: ground, duration: 0.6, ease: 'power2.in', modifiers });
    } else {
      tl.to(target, { y: ground - height, duration: dur, ease: 'power1.out', modifiers });
      tl.to(target, { y: ground, duration: dur, ease: 'power1.in', modifiers });
    }
    height *= restitution;
  }
  tl.to(target, { y: ground, duration: 1, modifiers }); 
  return tl;
};

const sineWave: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const ampX = 80 + 300 * range;  // Clamped
  const ampY = 10 + 60 * range;   // Clamped
  const progress = { t: 0 };
  return gsap.to(progress, {
    t: 1, duration: 3, repeat: -1, ease: 'none',
    onUpdate() {
      const angle = progress.t * TAU;
      target.x = originX + Math.sin(angle) * ampX;
      target.y = originY + Math.cos(angle * 2) * ampY;
    },
  });
};

const orbit: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const radius = 50 + 250 * range;  // Clamped
  const progress = { t: 0 };
  return gsap.to(progress, {
    t: 1, duration: 4, repeat: -1, ease: 'none',
    onUpdate() {
      const angle = progress.t * TAU;
      target.x = originX + Math.cos(angle) * radius;
      target.y = originY + Math.sin(angle) * radius;
    },
  });
};

const pendulum: AnimationPreset = ({ target }) => {
  kill(target);
  const maxAngle = PI / 8; // Clamped to ~22 deg
  const tl = gsap.timeline({ repeat: -1, yoyo: true });
  tl.fromTo(target, { rotation: -maxAngle }, {
    rotation: maxAngle, duration: 1.5, ease: 'sine.inOut',
  });
  return tl;
};

const elasticSnap: AnimationPreset = ({ target, originX, range }) => {
  kill(target);
  const dist = 100 + 300 * range; // Clamped
  target.x = originX - dist;
  const tl = gsap.timeline();
  tl.to(target, { x: originX, duration: 1.8, ease: 'elastic.out(1, 0.4)' });
  tl.to(target, { x: "+=10", duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  return tl;
};

const lissajous: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const A = 60 + 250 * range; // Clamped
  const B = 40 + 200 * range; // Clamped
  const a = 3, b = 2, delta = PI / 2;
  const progress = { t: 0 };
  return gsap.to(progress, {
    t: 1, duration: 5, repeat: -1, ease: 'none',
    onUpdate() {
      const angle = progress.t * TAU;
      target.x = originX + A * Math.sin(a * angle + delta);
      target.y = originY + B * Math.sin(b * angle);
    },
  });
};

const figure8: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const size = 50 + 250 * range; // Clamped
  const progress = { t: 0 };
  return gsap.to(progress, {
    t: 1, duration: 4, repeat: -1, ease: 'none',
    onUpdate() {
      const angle = progress.t * TAU;
      const denom = 1 + Math.sin(angle) * Math.sin(angle);
      target.x = originX + (size * Math.cos(angle)) / denom;
      target.y = originY + (size * Math.sin(angle) * Math.cos(angle)) / denom;
    },
  });
};

const zigzag: AnimationPreset = ({ target, originX, originY, range }) => {
  kill(target);
  const ampX = 40 + 250 * range; // Clamped
  const ampY = 60 + 200 * range; // Clamped
  const progress = { t: 0 };
  return gsap.to(progress, {
    t: 1, duration: 3, repeat: -1, ease: 'none',
    onUpdate() {
      const p = progress.t;
      const triWave = Math.abs(((p * 4) % 2) - 1);
      target.x = originX + (triWave * 2 - 1) * ampX;
      target.y = originY + (((p * 4) % 1) - 0.5) * ampY;
    },
  });
};

const breathe: AnimationPreset = ({ target }) => {
  const sX = target.scale.x;
  const sY = target.scale.y;
  kill(target);
  const tl = gsap.timeline({ repeat: -1, yoyo: true });
  tl.to(target.scale, { x: sX * 1.1, y: sY * 1.1, duration: 2.2, ease: 'sine.inOut' }, 0);
  tl.to(target, { alpha: 0.75, duration: 2.2, ease: 'sine.inOut' }, 0);
  return tl;
};

// ═══════════════════════════════════════════════
//  C O M P L E X   C O M B O S
// ═══════════════════════════════════════════════

const tornado: AnimationPreset = ({ target, originY, range }) => {
  const sX = target.scale.x;
  const sY = target.scale.y;
  kill(target);
  const dist = 100 + 250 * range; // Clamped
  const tl = gsap.timeline({ repeat: -1, yoyo: true });
  tl.to(target, { rotation: PI * 2, duration: 1.5, ease: 'none' }, 0);
  tl.to(target.scale, { x: sX * 0.6, y: sY * 0.6, duration: 1.5, ease: 'power2.inOut' }, 0);
  tl.to(target, { y: originY - dist, duration: 1.5, ease: 'power2.inOut' }, 0);
  return tl;
};

const rubberBand: AnimationPreset = ({ target }) => {
  const sX = target.scale.x;
  const sY = target.scale.y;
  kill(target);
  const tl = gsap.timeline({ repeat: -1 });
  tl.to(target.scale, { x: sX * 1.25, y: sY * 0.75, duration: 0.25, ease: 'power2.out' });
  tl.to(target.scale, { x: sX * 0.85, y: sY * 1.15, duration: 0.2, ease: 'power2.out' });
  tl.to(target.scale, { x: sX, y: sY, duration: 0.3, ease: 'elastic.out(1, 0.3)' });
  tl.to(target, { duration: 0.5 }); // pause
  return tl;
};

const meteor: AnimationPreset = ({ target, originX, originY }) => {
  kill(target);
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
  target.x = -400;
  target.y = -400;
  target.alpha = 0;
  tl.to(target, { x: originX, y: originY, alpha: 1, rotation: PI, duration: 1, ease: 'power2.out' });
  tl.to(target, { x: W + 400, y: H + 400, alpha: 0, rotation: TAU, duration: 1, ease: 'power2.in' });
  return tl;
};

const heartbeat: AnimationPreset = ({ target }) => {
  const sX = target.scale.x;
  const sY = target.scale.y;
  kill(target);
  const tl = gsap.timeline({ repeat: -1 });
  tl.to(target.scale, { x: sX * 1.25, y: sY * 1.25, duration: 0.12, ease: 'power3.out' });
  tl.to(target.scale, { x: sX, y: sY, duration: 0.1, ease: 'power3.in' });
  tl.to(target.scale, { x: sX * 1.4, y: sY * 1.4, duration: 0.12, ease: 'power3.out' }, '+=0.1');
  tl.to(target.scale, { x: sX, y: sY, duration: 0.15, ease: 'power3.in' });
  tl.to(target, { duration: 0.8 }); // rest
  return tl;
};

// ═══════════════════════════════════════════════
//  R E G I S T R Y
// ═══════════════════════════════════════════════

export const animationRegistry: Record<string, AnimationPreset> = {
  // Intro
  popIn, slideFromLeft, slideFromRight, slideFromTop, slideFromBottom, fadeIn,
  // Looping
  spin, hover, bounce, pulse, wiggle, flicker, slide, fade,
  // Physics & Math
  gravityBounce, sineWave, orbit, pendulum, elasticSnap, lissajous, figure8, zigzag, breathe,
  // Complex combos
  tornado, rubberBand, meteor, heartbeat,
};

export function playAnimation(key: string, ctx: AnimationContext): gsap.core.Animation | null {
  const preset = animationRegistry[key];
  if (!preset) return null;
  return preset(ctx);
}
