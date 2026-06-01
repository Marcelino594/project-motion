import nlp from 'compromise';

import { BackgroundIntent, ParsedIntent } from './types';

// ═══════════════════════════════════════════════
//  D I C T I O N A R I E S
// ═══════════════════════════════════════════════

// ── Range ──
const RANGE_WORDS: Record<string, string> = {
  'narrow':'narrow','small':'narrow','tight':'narrow','subtle':'narrow','tiny':'narrow','mini':'narrow',
  'normal':'normal','medium':'normal','default':'normal',
  'wide':'wide','broad':'wide','large':'wide','big':'wide','spread':'wide','expanded':'wide',
  'full':'full','fullscreen':'full','entire':'full','max':'full','maximum':'full','screen':'full','huge':'full',
};

// ── Shape ──
const SHAPE_SYNONYMS: Record<string, string> = {
  // Circles / orbs
  'circle':'circle','circles':'circle','dot':'circle','dots':'circle',
  'ball':'circle','balls':'circle','sphere':'circle','spheres':'circle',
  'round':'circle','oval':'circle','ring':'circle','orb':'circle','bubble':'circle','ellipse':'circle',
  // Squares / rects
  'square':'square','squares':'square','box':'square','boxes':'square',
  'cube':'square','cubes':'square','block':'square','blocks':'square',
  'rect':'rectangle','rectangle':'rectangle','rectangles':'rectangle','bar':'rectangle',
  // Triangles
  'triangle':'triangle','triangles':'triangle','tri':'triangle',
  'pyramid':'triangle','wedge':'triangle','cone':'triangle','arrow':'triangle',
  // Polygons
  'polygon':'polygon','polygons':'polygon','poly':'polygon',
  'hexagon':'hexagon','hex':'hexagon','pentagon':'polygon','octagon':'polygon',
  'diamond':'polygon','rhombus':'polygon',
  // Stars & decorative
  'star':'star','stars':'star','asterisk':'star',
  'heart':'heart','hearts':'heart','love':'heart',
  // Misc assets (trigger Iconify lookup)
  'rocket':'rocket','rocketship':'rocket','spaceship':'rocket','spacecraft':'rocket',
  'car':'car','vehicle':'car','auto':'car','automobile':'car',
  'logo':'logo','icon':'logo','badge':'logo',
  'text':'text','word':'text','label':'text','letter':'text','letters':'text',
  'moon':'moon','crescent':'moon',
  'sun':'sun','sunshine':'sun',
  'tree':'tree','plant':'tree',
  'house':'house','home':'house','building':'house',
  'crown':'crown','king':'crown',
  'lightning':'lightning','bolt':'lightning','thunder':'lightning',
  'fire':'fire','flame':'fire','flames':'fire',
  'snowflake':'snowflake','snow':'snowflake',
  'cloud':'cloud','clouds':'cloud',
  'flag':'flag',
  'eye':'eye',
  'music':'music','note':'music','notes':'music',
  'shield':'shield','crest':'shield',
};

// ── Color ──
const COLOR_SYNONYMS: Record<string, string> = {
  'red':'red','crimson':'red','scarlet':'red','ruby':'red','cherry':'red','maroon':'red','blood':'red',
  'blue':'blue','azure':'blue','navy':'blue','cobalt':'blue','sapphire':'blue','sky':'blue','ocean':'blue','indigo':'blue',
  'green':'green','lime':'green','emerald':'green','jade':'green','olive':'green','mint':'green','forest':'green',
  'yellow':'yellow','gold':'yellow','golden':'yellow','amber':'yellow','lemon':'yellow','honey':'yellow','sunny':'yellow',
  'purple':'purple','violet':'purple','lavender':'purple','plum':'purple','grape':'purple','magenta':'purple','mauve':'purple',
  'orange':'orange','tangerine':'orange','peach':'orange','coral':'orange','apricot':'orange','rust':'orange',
  'pink':'pink','rose':'pink','blush':'pink','salmon':'pink','fuchsia':'pink',
  'neon':'neon','glow':'neon','glowing':'neon','fluorescent':'neon','luminous':'neon',
  'white':'white','snow':'white','ivory':'white','pearl':'white','cream':'white',
  'black':'black','shadow':'black','midnight':'black','obsidian':'black','onyx':'black',
  'cyan':'cyan','aqua':'cyan','teal':'cyan','turquoise':'cyan',
};

// ── Animation: multi-word phrases (checked first) ──
const ANIMATION_PHRASES: [string, string][] = [
  // Slide from direction
  ['slide from left','slideFromLeft'],['fly from left','slideFromLeft'],['enter from left','slideFromLeft'],
  ['come from left','slideFromLeft'],['enter left','slideFromLeft'],['from the left','slideFromLeft'],['coming from left','slideFromLeft'],
  ['slide from right','slideFromRight'],['fly from right','slideFromRight'],['enter from right','slideFromRight'],
  ['come from right','slideFromRight'],['enter right','slideFromRight'],['from the right','slideFromRight'],
  ['slide from top','slideFromTop'],['fly from top','slideFromTop'],['enter from top','slideFromTop'],
  ['drop in','slideFromTop'],['drop down','slideFromTop'],['from the top','slideFromTop'],['from above','slideFromTop'],
  ['fall from top','slideFromTop'],['falling from top','slideFromTop'],
  ['slide from bottom','slideFromBottom'],['fly from bottom','slideFromBottom'],['enter from bottom','slideFromBottom'],
  ['rise up','slideFromBottom'],['from the bottom','slideFromBottom'],['from below','slideFromBottom'],
  ['pop up','slideFromBottom'],['coming up','slideFromBottom'],
  // Fades
  ['fade in','fadeIn'],['fades in','fadeIn'],['fading in','fadeIn'],['fade into view','fadeIn'],
  ['fade out','fade'],['fades out','fade'],['fading out','fade'],
  // Combos
  ['rubber band','rubberBand'],['squash and stretch','rubberBand'],
  ['figure 8','figure8'],['figure eight','figure8'],['infinity path','figure8'],['infinity loop','figure8'],
  ['sine wave','sineWave'],['wave motion','sineWave'],['wave pattern','sineWave'],
  ['gravity bounce','gravityBounce'],['realistic bounce','gravityBounce'],['physics bounce','gravityBounce'],
  ['drop and bounce','gravityBounce'],['drop a bouncing','gravityBounce'],['falling bounce','gravityBounce'],
  ['elastic snap','elasticSnap'],['snap in','elasticSnap'],['spring snap','elasticSnap'],
  // Scale
  ['grow and shrink','pulse'],['scale up','popIn'],['scale down','fade'],
  ['zoom in','popIn'],['zoom out','fade'],
  // Continuous
  ['go around','orbit'],['fly around','orbit'],['circle around','orbit'],
  ['go up and down','hover'],['move up and down','hover'],
  ['back and forth','slide'],['left and right','slide'],
  ['spin around','spin'],['rotate around','spin'],
];

// ── Animation: single-word ──
const ANIMATION_WORDS: Record<string, string> = {
  // popIn
  'pop':'popIn','popping':'popIn','appear':'popIn','appearing':'popIn','intro':'popIn','popup':'popIn',
  'explode':'popIn','burst':'popIn',
  // spin
  'spin':'spin','spinning':'spin','spins':'spin','rotate':'spin','rotating':'spin',
  'rotation':'spin','rotates':'spin','turn':'spin','turning':'spin','twirl':'spin','twirling':'spin',
  'whirl':'spin','whirling':'spin','revolve':'spin',
  // hover
  'hover':'hover','hovering':'hover','hovers':'hover','float':'hover','floating':'hover',
  'floats':'hover','levitate':'hover','levitating':'hover','drift':'hover','drifting':'hover',
  'glide':'hover','gliding':'hover','soar':'hover',
  // bounce
  'bounce':'bounce','bouncing':'bounce','bounces':'bounce','jump':'bounce','jumping':'bounce',
  'jumps':'bounce','hop':'bounce','hopping':'bounce','spring':'bounce','springing':'bounce',
  'rebound':'bounce','boing':'bounce',
  // pulse
  'pulse':'pulse','pulsing':'pulse','pulses':'pulse','pulsate':'pulse','pulsating':'pulse',
  'throb':'pulse','throbbing':'pulse','beat':'pulse','beating':'pulse','heartbeat':'heartbeat',
  // wiggle
  'wiggle':'wiggle','wiggling':'wiggle','wiggles':'wiggle','shake':'wiggle','shaking':'wiggle',
  'shakes':'wiggle','shaky':'wiggle','jitter':'wiggle','jittering':'wiggle','jittery':'wiggle',
  'vibrate':'wiggle','vibrating':'wiggle','vibration':'wiggle',
  'tremble':'wiggle','trembling':'wiggle','quake':'wiggle','quaking':'wiggle','wobble':'wiggle',
  // flicker
  'flicker':'flicker','flickering':'flicker','flickers':'flicker','glitch':'flicker',
  'glitching':'flicker','glitchy':'flicker','blink':'flicker','blinking':'flicker',
  'blinks':'flicker','strobe':'flicker','strobing':'flicker','flash':'flicker','flashing':'flicker',
  'flashes':'flicker','twinkle':'flicker','twinkling':'flicker',
  // slide
  'slide':'slide','sliding':'slide','slides':'slide',
  'move':'slide','moving':'slide','pan':'slide','panning':'slide','sweep':'slide',
  // fade
  'fade':'fade','fading':'fade','fades':'fade','dim':'fade','dimming':'fade','disappear':'fade','vanish':'fade',
  // grow / shrink → map to existing animations
  'grow':'popIn','growing':'popIn','expand':'popIn','expanding':'popIn','enlarge':'popIn',
  'shrink':'fade','shrinking':'fade','contract':'fade','contracting':'fade','scale':'popIn',
  // fly
  'fly':'meteor','flying':'meteor','flies':'meteor','soaring':'meteor','zoom':'meteor','zooming':'meteor',
  'launch':'meteor','launching':'meteor','shoot':'meteor','shooting':'meteor',
  // fadeIn
  'materialize':'fadeIn','materializing':'fadeIn',
  // tornado
  'tornado':'tornado','vortex':'tornado','swirl':'tornado','swirling':'tornado',
  'cyclone':'tornado','whirlwind':'tornado','spiral':'tornado','spiraling':'tornado','twisting':'tornado',
  // rubberBand
  'rubber':'rubberBand','elastic':'rubberBand','squash':'rubberBand',
  'stretch':'rubberBand','stretching':'rubberBand','jelly':'rubberBand','squishy':'rubberBand','rubbery':'rubberBand',
  // Physics & Math
  'orbit':'orbit','orbiting':'orbit','orbits':'orbit','revolving':'orbit','circling':'orbit',
  'pendulum':'pendulum','swing':'pendulum','swinging':'pendulum','sway':'pendulum','swaying':'pendulum',
  'wave':'sineWave','waving':'sineWave','wavy':'sineWave','ripple':'sineWave','undulate':'sineWave',
  'lissajous':'lissajous',
  'zigzag':'zigzag','zigzagging':'zigzag','zig':'zigzag','zag':'zigzag',
  'breathe':'breathe','breathing':'breathe','inhale':'breathe','exhale':'breathe',
  'gravity':'gravityBounce','falling':'gravityBounce','fall':'gravityBounce','drop':'gravityBounce','plummet':'gravityBounce',
  'snap':'elasticSnap','snapping':'elasticSnap',
  'meteor':'meteor','comet':'meteor',
  'pump':'heartbeat','pumping':'heartbeat',
  'figure8':'figure8','infinity':'figure8',
  // Canonical camelCase keys (direct preset lookup)
  'popin':'popIn','popIn':'popIn','pop-in':'popIn','fadein':'fadeIn','fadeIn':'fadeIn','fade-in':'fadeIn',
  'fadeout':'fade','fade-out':'fade',
  'slidefromleft':'slideFromLeft','slideFromLeft':'slideFromLeft',
  'slidefromright':'slideFromRight','slideFromRight':'slideFromRight',
  'slidefromtop':'slideFromTop','slideFromTop':'slideFromTop',
  'slidefrombottom':'slideFromBottom','slideFromBottom':'slideFromBottom',
  'gravitybounce':'gravityBounce','gravityBounce':'gravityBounce',
  'elasticsnap':'elasticSnap','elasticSnap':'elasticSnap',
  'sinewave':'sineWave','sineWave':'sineWave',
  'rubberband':'rubberBand','rubberBand':'rubberBand',
};

// ── Position ──
const POSITION_WORDS: Record<string, string> = {
  'left':'left','right':'right',
  'center':'center','centered':'center','centre':'center','middle':'center',
  'top':'top','bottom':'bottom','upper':'top','lower':'bottom',
  // Additional directional aliases
  'up':'top','down':'bottom','above':'top','below':'bottom',
  'floor':'bottom','ceiling':'top','ground':'bottom',
  'topleft':'top-left','top-left':'top-left','upperleft':'top-left','upper-left':'top-left',
  'topright':'top-right','top-right':'top-right','upperright':'top-right','upper-right':'top-right',
  'bottomleft':'bottom-left','bottom-left':'bottom-left','lowerleft':'bottom-left','lower-left':'bottom-left',
  'bottomright':'bottom-right','bottom-right':'bottom-right','lowerright':'bottom-right','lower-right':'bottom-right',
  'foreground':'center','background':'center',
};

// ── Size modifiers ──
const SIZE_WORDS: Record<string, string> = {
  'tiny':'tiny','mini':'tiny','miniature':'tiny','teeny':'tiny','microscopic':'tiny','nano':'tiny','itty':'tiny',
  'small':'small','little':'small','petite':'small','compact':'small','slight':'small',
  'normal':'normal','medium':'normal','regular':'normal','default':'normal','moderate':'normal',
  'large':'large','big':'large','huge':'large','enormous':'large','fat':'large',
  'giant':'huge','massive':'huge','gigantic':'huge','colossal':'huge','immense':'huge','grand':'huge','majestic':'huge',
  'full':'huge','fullsize':'huge','maximum':'huge','max':'huge',
};

// ── Speed modifiers ──
const SPEED_WORDS: Record<string, string> = {
  'slow':'slow','slowly':'slow','gentle':'slow','gently':'slow','lazy':'slow','leisurely':'slow',
  'fast':'fast','quickly':'fast','rapid':'fast','rapidly':'fast','swift':'fast','speedy':'fast',
  'normal':'normal',
};

// ── Boundary Rules ──
const BOUNDARY_WORDS: Record<string, 'contained' | 'off-screen'> = {
  'contained':'contained','inside':'contained','bounded':'contained','locked':'contained','safe':'contained','stay':'contained','keep':'contained','within':'contained',
  'offscreen':'off-screen','off-screen':'off-screen','beyond':'off-screen','outside':'off-screen',
};

// ── Background palettes ──
const PALETTE_MAP: Record<string, number[]> = {
  'sunset':    [0xFF6B35, 0xF7931E, 0xFFD700, 0xFF4500, 0xDC143C],
  'ocean':     [0x006994, 0x00B4D8, 0x48CAE4, 0x0077B6, 0x023E8A],
  'forest':    [0x1B4332, 0x2D6A4F, 0x40916C, 0x52B788, 0x74C69D],
  'neon':      [0xFF00FF, 0x00FFFF, 0x39FF14, 0xFF3131, 0xFFFF00],
  'pastel':    [0xFFB3BA, 0xBAE1FF, 0xBAFFCA, 0xFFDFBA, 0xE8BAFF],
  'candy':     [0xFF69B4, 0xFF1493, 0x9B59B6, 0x3498DB, 0x1ABC9C],
  'aurora':    [0x00FF87, 0x00C9FF, 0x7B2FBE, 0xFF3CAC, 0x00FF87],
  'fire':      [0xFF0000, 0xFF4500, 0xFF8C00, 0xFFD700, 0xFFF8DC],
  'ice':       [0xE0F7FA, 0xB2EBF2, 0x80DEEA, 0x4DD0E1, 0x26C6DA],
  'midnight':  [0x0D1B2A, 0x1B2838, 0x1B3A4B, 0x3A506B, 0x5BC0BE],
  'retro':     [0xF4A261, 0xE76F51, 0x2A9D8F, 0x264653, 0xE9C46A],
  'cyberpunk': [0xFF2079, 0x440BD4, 0x04D9FF, 0x7B61FF, 0xFF6EC7],
  'vaporwave': [0xFF71CE, 0x01CDFE, 0x05FFA1, 0xB967FF, 0xFFFB96],
  'earth':     [0x8B4513, 0xCD853F, 0xDEB887, 0xF5DEB3, 0x556B2F],
};

// ── Background color words → hex ──
const BG_COLOR_HEX: Record<string, number> = {
  'red':0xFF3B30,'blue':0x007AFF,'green':0x34C759,'yellow':0xFFCC00,
  'purple':0xAF52DE,'orange':0xFF9500,'pink':0xFF2D55,'white':0xFFFFFF,
  'black':0x111111,'cyan':0x00BCD4,'teal':0x009688,'navy':0x001F3F,
  'gray':0x666666,'grey':0x666666,'dark':0x1A1A2E,'light':0xE0E0E0,
  'indigo':0x3F51B5,'coral':0xFF6F61,'mint':0x98FF98,'lavender':0xE6E6FA,
  'crimson':0xDC143C,'gold':0xFFD700,'silver':0xC0C0C0,'maroon':0x800000,
  'olive':0x808000,'salmon':0xFA8072,'aqua':0x00FFFF,'magenta':0xFF00FF,
  'turquoise':0x40E0D0,'amber':0xFFBF00,'violet':0xEE82EE,'emerald':0x50C878,
};

// ── Gradient presets ──
const GRADIENT_MAP: Record<string, [number, number]> = {
  'sunset':    [0xFF6B35, 0xDC143C],
  'ocean':     [0x006994, 0x48CAE4],
  'sky':       [0x87CEEB, 0x1E90FF],
  'fire':      [0xFF4500, 0xFFD700],
  'night':     [0x0D1B2A, 0x3A506B],
  'forest':    [0x1B4332, 0x52B788],
  'aurora':    [0x00FF87, 0x7B2FBE],
  'candy':     [0xFF69B4, 0x9B59B6],
  'neon':      [0xFF00FF, 0x00FFFF],
  'ice':       [0xB2EBF2, 0x26C6DA],
  'cyberpunk': [0xFF2079, 0x04D9FF],
  'vaporwave': [0xFF71CE, 0x01CDFE],
  'warm':      [0xFF6B35, 0xFFD700],
  'cool':      [0x006994, 0x00FFFF],
  'royal':     [0x3F51B5, 0xAF52DE],
  'midnight':  [0x0D1B2A, 0x1B3A4B],
};

// ─────────────────────────────────────────────
// Tokenizer
// ─────────────────────────────────────────────
function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 0);
}

// ─────────────────────────────────────────────
// Background parser
// ─────────────────────────────────────────────
function parseBackground(lower: string, words: string[]): BackgroundIntent | null {
  const hasBgKeyword = words.some(w =>
    ['background', 'bg', 'backdrop', 'canvas', 'environment', 'set'].includes(w)
  );

  for (const word of words) {
    if (PALETTE_MAP[word]) {
      if (hasBgKeyword || lower.includes('theme') || lower.includes('palette') || lower.includes('color scheme')) {
        return { type: 'palette', colors: PALETTE_MAP[word] };
      }
    }
  }

  const hasGradientKeyword = words.some(w => ['gradient', 'gradual', 'blend', 'fade', 'sky'].includes(w));
  if (hasGradientKeyword || hasBgKeyword) {
    for (const word of words) {
      if (GRADIENT_MAP[word]) {
        return { type: 'gradient', colors: [...GRADIENT_MAP[word]], angle: 180 };
      }
    }
    const foundColors: number[] = [];
    for (const word of words) {
      if (BG_COLOR_HEX[word] && foundColors.length < 2) {
        foundColors.push(BG_COLOR_HEX[word]);
      }
    }
    if (foundColors.length >= 2) {
      return { type: 'gradient', colors: foundColors, angle: 180 };
    }
  }

  const themeWords = ['sunset', 'ocean', 'midnight', 'cyberpunk', 'vaporwave', 'aurora', 'forest', 'desert'];
  for (const tw of themeWords) {
    if (lower.includes(tw)) {
      if (GRADIENT_MAP[tw]) return { type: 'gradient', colors: [...GRADIENT_MAP[tw]], angle: 180 };
      if (PALETTE_MAP[tw]) return { type: 'palette', colors: PALETTE_MAP[tw] };
    }
  }

  if (hasBgKeyword) {
    for (const word of words) {
      if (BG_COLOR_HEX[word]) {
        return { type: 'solid', colors: [BG_COLOR_HEX[word]] };
      }
    }
  }

  return null;
}

// ─────────────────────────────────────────────
// Main parser
// ─────────────────────────────────────────────
export function parsePrompt(text: string): ParsedIntent {
  const lower = text.toLowerCase().trim();
  const doc = nlp(lower);
  const words = tokenize(lower);

  const detectedShapes: string[] = [];
  for (const word of words) {
    if (SHAPE_SYNONYMS[word]) { 
      detectedShapes.push(SHAPE_SYNONYMS[word]);
    }
  }
  let detectedShape = detectedShapes[0] || null;

  if (!detectedShape) {
    const ignoredWords = new Set([
      'a', 'an', 'the', 'with', 'on', 'in', 'at', 'and', 'of', 'for', 'to',
      'effect', 'motion', 'animation', 'background', 'bg', 'color', 
      'shape', 'gradient', 'palette', 'pattern', 'screen', 
      'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
      'dozen', 'hundred', 'thousand', 'many', 'lots', 'swarm', 'group', 'pile', 'clutter'
    ]);
    const addAll = (dict: Record<string, string>) => Object.keys(dict).forEach(w => ignoredWords.add(w));
    addAll(COLOR_SYNONYMS);
    addAll(ANIMATION_WORDS);
    addAll(POSITION_WORDS);
    addAll(SIZE_WORDS);
    addAll(SPEED_WORDS);
    addAll(RANGE_WORDS);

    const nouns = doc.nouns().out('array') as string[];
    for (const noun of nouns) {
      const filtered = tokenize(noun).filter(w => !ignoredWords.has(w));
      if (filtered.length > 0) {
        detectedShape = filtered.join(' ');
        break;
      }
    }

    if (!detectedShape) {
      for (const word of words) {
        if (!ignoredWords.has(word)) {
          detectedShape = word;
          break;
        }
      }
    }
  }

  const detectedColors: string[] = [];
  for (const word of words) {
    if (COLOR_SYNONYMS[word]) { 
      detectedColors.push(COLOR_SYNONYMS[word]);
    }
  }
  let detectedColor = detectedColors[0] || null;

  let detectedAnimation: string | null = null;
  let detectedPosition: string | null = null;
  let detectedSize: string | null = null;
  let detectedSpeed: string | null = null;

  for (const [phrase, key] of ANIMATION_PHRASES) {
    if (lower.includes(phrase)) { detectedAnimation = key; break; }
  }
  if (!detectedAnimation) {
    for (const word of words) {
      if (ANIMATION_WORDS[word]) { detectedAnimation = ANIMATION_WORDS[word]; break; }
    }
  }

  for (const word of words) {
    if (POSITION_WORDS[word]) { detectedPosition = POSITION_WORDS[word]; break; }
  }

  for (const word of words) {
    if (SIZE_WORDS[word]) { detectedSize = SIZE_WORDS[word]; break; }
  }

  if (lower.includes('very slow') || lower.includes('extremely slow')) detectedSpeed = 'very slow';
  else if (lower.includes('very fast') || lower.includes('extremely fast') || lower.includes('hyper')) detectedSpeed = 'very fast';
  else {
    for (const word of words) {
      if (SPEED_WORDS[word]) { detectedSpeed = SPEED_WORDS[word]; break; }
    }
  }

  let detectedRange: string | null = null;
  for (const word of words) {
    if (RANGE_WORDS[word]) { detectedRange = RANGE_WORDS[word]; break; }
  }

  let detectedCount = 1;

  // ── Number Extraction ──
  // Priority 1: Regex digit match (e.g. "10 squares", "3 balls")
  const digitMatch = lower.match(/\b(\d+)\b/);
  if (digitMatch) {
    const parsed = parseInt(digitMatch[1], 10);
    if (parsed > 0 && parsed <= 500) {
      detectedCount = parsed;
    }
  } else {
    // Priority 2: Compromise NLP number words (e.g. "ten circles")
    try {
      const numData = (doc.clone() as any).numbers().json() as Array<{ normal?: number }>;
      if (numData && numData.length > 0 && typeof numData[0].normal === 'number') {
        const n = numData[0].normal;
        if (n > 0 && n <= 500) detectedCount = n;
      }
    } catch (_e) {}

    // Priority 3: Plural trigger words → default to 12 if no number given
    const pluralTriggers = ['many', 'lots', 'swarm', 'group', 'dozen', 'hundred', 'pile', 'clutter', 'particles'];
    const isPlural = pluralTriggers.some(t => lower.includes(t)) ||
                     ['circles','squares','stars','hearts','dots','balls','cubes','triangles','spheres','polygons'].some(p => lower.includes(p));
    if (isPlural && detectedCount === 1) detectedCount = 12;
  }

  let detectedLayout: 'single' | 'scatter' | 'grid' | 'spiral' | 'row' = detectedCount > 1 ? 'scatter' : 'single';
  if (lower.includes('grid') || lower.includes('matrix')) detectedLayout = 'grid';
  else if (lower.includes('spiral')) detectedLayout = 'spiral';
  else if (lower.includes('row') || lower.includes('line')) detectedLayout = 'row';
  else if (lower.includes('scatter') || lower.includes('random')) detectedLayout = 'scatter';

  // ── Text Extraction ──
  let detectedText = '';
  const textMatch = lower.match(/(?:saying|text|word|label|quote|write)\s+['"“](.*?)['"”]/i) || 
                    lower.match(/(?:saying|text|word|label|quote|write)\s+([a-z0-9]+)/i);
  if (textMatch) {
    detectedText = textMatch[1].toUpperCase();
    detectedShape = 'text';
  }

  let detectedBoundary: 'contained' | 'off-screen' | undefined = undefined;
  for (const word of words) {
    if (BOUNDARY_WORDS[word]) { detectedBoundary = BOUNDARY_WORDS[word]; break; }
  }

  const background = parseBackground(lower, words);

  return {
    shape: detectedShape,
    color: detectedColor,
    animation: detectedAnimation,
    position: detectedPosition,
    size: detectedSize,
    speed: detectedSpeed,
    range: detectedRange,
    background,
    count: detectedCount,
    layout: detectedLayout,
    text: detectedText || undefined,
    colors: detectedColors.length > 0 ? detectedColors : undefined,
    shapes: detectedShapes.length > 0 ? detectedShapes : undefined,
    boundary: detectedBoundary,
    targetPosition: detectedPosition, // Re-use simplified position as target for now
  };
}
