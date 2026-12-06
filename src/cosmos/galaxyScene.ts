import {
  hsvToRgb,
  RGB,
  SeededRNG,
  starColor,
  warmColor,
} from './math';
import { drawRealMoon, drawRealStar, drawSoftBloom } from './starRenderer';

export const BASE_W = 1000;
export const BASE_H = 640;
export const GY = 45;
export const ZOOM_START = 0.9;
export const ZOOM_END = 0.45;
export const GALAXY_TIME = 7.0;
export const TEXT_START = 0.6;
export const TEXT_TIME = 9.0;
export const PAUSE_TIME = 0.5;
export const ZOOM_TIME = 6.0;
export const SWIRL = 2.5;
export const S_STEP = 3.6;
export const LETTER_DOT = 2.6;
export const LINE_H = 11 * S_STEP + 8;
export const TEXT_Y = -205;
export const LETTER_DUR = 0.28;
export const GDUR = 0.6;
export const TILT = 0.45;

export const PHRASE = [
  'if i could hang a star,',
  'each time you crossed my mind,',
  'the cosmos would be jealous',
  "of the galaxy i'd design",
];

const GLYPHS: Record<string, string> = {
  I: '#####/..#../..#../..#../..#../..#../#####/...../.....',
  f: '..##./.#.../####./.#.../.#.../.#.../.#.../...../.....',
  i: '..#../...../.##../..#../..#../..#../.###./...../.....',
  c: '...../...../.###./#..../#..../#..../.###./...../.....',
  o: '...../...../.###./#...#/#...#/#...#/.###./...../.....',
  u: '...../...../#...#/#...#/#...#/#..##/.##.#/...../.....',
  l: '.##../..#../..#../..#../..#../..#../.###./...../.....',
  d: '....#/....#/.####/#...#/#...#/#...#/.####/...../.....',
  h: '#..../#..../#.##./##..#/#...#/#...#/#...#/...../.....',
  a: '...../...../.###./....#/.####/#...#/.####/...../.....',
  n: '...../...../#.##./##..#/#...#/#...#/#...#/...../.....',
  g: '...../...../.####/#...#/#...#/#...#/.####/....#/.###.',
  s: '...../...../.####/#..../.###./....#/####./...../.....',
  t: '.#.../.#.../####./.#.../.#.../.#.../..##./...../.....',
  r: '...../...../#.##./##..#/#..../#..../#..../...../.....',
  e: '...../...../.###./#...#/#####/#..../.###./...../.....',
  m: '...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#/...../.....',
  y: '...../...../#...#/#...#/#...#/.####/....#/...#./.##..',
  w: '...../...../#...#/#...#/#.#.#/#.#.#/.#.#./...../.....',
  b: '#..../#..../####./#...#/#...#/#...#/####./...../.....',
  j: '...#./...../..##./...#./...#./...#./...#./#..#./.##..',
  x: '...../...../#...#/.#.#./..#../.#.#./#...#/...../.....',
  ',': '...../...../...../...../...../...../..#../..#../.#...',
  "'": '..#../..#../.#.../...../...../...../...../...../.....',
};

interface GalaxyStar {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  size: number;
  color: RGB;
  delay: number;
  spikes: boolean;
  twinklePhase: number;
  curX: number;
  curY: number;
}

interface TextStar {
  ex: number;
  ey: number;
  delay: number;
  sign: number;
  flight: RGB;
  final: RGB;
  srcIdx: number;
  sx: number | null;
  sy: number | null;
}

interface BgStar {
  x: number;
  y: number;
  size: number;
  color: RGB;
  spikes: boolean;
  twinklePhase: number;
}

interface FarGalaxy {
  appearAt: number;
  x: number;
  y: number;
  a: number;
  b: number;
  ang: number;
  outer: RGB;
  inner: RGB;
}

interface DeepStar {
  appearAt: number;
  x: number;
  y: number;
  size: number;
  color: RGB;
  spikes: boolean;
}

export interface PinnedStar {
  cx: number; // canvas x in centered BASE coords (y up)
  cy: number; // canvas y in centered BASE coords (y up)
  radius: number;
  color: RGB;
  spikes: boolean;
  twinkle: boolean;
  isBloom?: boolean;
}

export interface GalaxyScene {
  bgStars: BgStar[];
  galStars: GalaxyStar[];
  textStars: TextStar[];
  farGalaxies: FarGalaxy[];
  deepStars: DeepStar[];
  glowLayers: Array<{ threshold: number; size: number; color: RGB }>;
  moonPos: { x: number; y: number; radius: number };
}

function place(x: number, y: number): [number, number] {
  const yy = y * 0.55;
  const c = Math.cos(TILT);
  const s = Math.sin(TILT);
  return [x * c - yy * s, x * s + yy * c];
}

export function createGalaxyScene(): GalaxyScene {
  const rng = new SeededRNG(7);
  const rawGal: Array<{ x: number; y: number; size: number; color: RGB; spikes: boolean }> = [];

  // Two spiral arms
  for (let i = 0; i < 1500; i++) {
    const r = 14 + 285 * Math.pow(rng.random(), 1.5);
    const d = r / 300;
    let x = 0;
    let y = 0;
    let kind: 'field' | 'young' | 'old' | 'hii' = 'field';
    let v = 1;
    if (rng.random() < 0.8) {
      const arm = rng.randInt(0, 1);
      const a = arm * Math.PI + 2.9 * Math.log(1 + r / 35);
      const s = 4 + r * 0.09;
      x = r * Math.cos(a) + rng.gauss(0, s);
      y = r * Math.sin(a) + rng.gauss(0, s);
      const roll = rng.random();
      if (d < 0.2) kind = 'old';
      else if (roll < 0.12) kind = 'hii';
      else if (roll < 0.6) kind = 'young';
      else kind = 'field';
      v = rng.uniform(0.68, 1.0);
    } else {
      const a = rng.uniform(0, Math.PI * 2);
      x = r * Math.cos(a);
      y = r * Math.sin(a);
      kind = rng.random() < 0.6 ? 'old' : 'field';
      v = rng.uniform(0.52, 0.88);
    }
    const [px, py] = place(x, y);
    const sz = rng.choice([1.6, 1.8, 2.0, 2.5, 2.8, 3.4]);
    rawGal.push({
      x: px,
      y: py,
      size: sz,
      color: starColor(rng, kind, v),
      spikes: sz >= 3.2 && rng.random() < 0.35,
    });
  }

  // Bulge
  for (let i = 0; i < 450; i++) {
    const r = Math.abs(rng.gauss(0, 32));
    const a = rng.uniform(0, Math.PI * 2);
    const [px, py] = place(r * Math.cos(a), r * Math.sin(a));
    const sz = rng.choice([1.8, 2.0, 2.5, 2.7, 3.2]);
    rawGal.push({
      x: px,
      y: py,
      size: sz,
      color: starColor(rng, 'old', rng.uniform(0.75, 1)),
      spikes: false,
    });
  }

  // Sparkle foreground diffraction stars
  for (let i = 0; i < 42; i++) {
    const r = rng.gauss(0, 150);
    const a = rng.uniform(0, Math.PI * 2);
    const [px, py] = place(r * Math.cos(a), r * Math.sin(a));
    rawGal.push({
      x: px,
      y: py,
      size: rng.uniform(3.6, 5.4),
      color: starColor(rng, 'young', 1.0),
      spikes: true,
    });
  }

  // Background field stars
  const bgStars: BgStar[] = [];
  for (let i = 0; i < 210; i++) {
    const size = rng.choice([1.0, 1.2, 1.4, 1.8, 2.2, 3.0]);
    bgStars.push({
      x: rng.uniform(-BASE_W * 0.65, BASE_W * 0.65),
      y: rng.uniform(-BASE_H * 0.65, BASE_H * 0.65),
      size,
      color: starColor(rng, 'field', rng.uniform(0.55, 1)),
      spikes: size >= 2.8,
      twinklePhase: rng.uniform(0, Math.PI * 2),
    });
  }

  // Deep space far galaxies
  const farGalaxies: FarGalaxy[] = [];
  let made = 0;
  while (made < 45) {
    const x = rng.uniform(-BASE_W / 2 + 20, BASE_W / 2 - 20);
    const y = rng.uniform(-BASE_H / 2 + 20, BASE_H / 2 - 20);
    if (Math.abs(x) < 345 && y < -145) continue;
    // Also keep Moon region clear
    if (Math.hypot(x - -350, y - 195) < 75) continue;
    const big = rng.random() < 0.14;
    const a = big ? rng.uniform(11, 18) : rng.uniform(4, 9);
    const b = a * rng.uniform(0.32, 0.68);
    const ang = rng.uniform(0, Math.PI);
    const hue = rng.choice([0.08, 0.1, 0.12, 0.6]);
    farGalaxies.push({
      appearAt: rng.uniform(0.05, 0.95),
      x,
      y,
      a,
      b,
      ang,
      outer: hsvToRgb(hue, 0.35, 0.45),
      inner: hsvToRgb(hue, 0.1, 0.98),
    });
    made++;
  }

  const deepStars: DeepStar[] = [];
  // Blue open star cluster (upper right)
  const cx = 380;
  const cy = 150;
  for (let i = 0; i < 280; i++) {
    const x = rng.gauss(cx, 45);
    const y = rng.gauss(cy, 55);
    if (Math.abs(x) > BASE_W / 2 - 5 || Math.abs(y) > BASE_H / 2 - 5) continue;
    const sz = rng.choice([1.2, 1.6, 2.0, 2.6, 3.2]);
    deepStars.push({
      appearAt: rng.uniform(0.2, 1.0),
      x,
      y,
      size: sz,
      color: hsvToRgb(rng.uniform(0.55, 0.62), rng.uniform(0.3, 0.8), rng.uniform(0.65, 1)),
      spikes: sz >= 2.8,
    });
  }

  // Extra field stars revealed during zoom-out
  for (let i = 0; i < 360; i++) {
    const x = rng.uniform(-BASE_W * 0.6, BASE_W * 0.6);
    const y = rng.uniform(-BASE_H * 0.6, BASE_H * 0.6);
    const sz = rng.choice([1.0, 1.2, 1.5, 2.0]);
    deepStars.push({
      appearAt: rng.uniform(0.0, 1.0),
      x,
      y,
      size: sz,
      color: starColor(rng, 'field', rng.uniform(0.5, 1)),
      spikes: false,
    });
  }

  // Galaxy stars initial scattered positions
  const galStars: GalaxyStar[] = rawGal.map((g) => {
    const sx = rng.uniform(-BASE_W / 2, BASE_W / 2);
    const sy = rng.uniform(-BASE_H / 2, BASE_H / 2);
    return {
      sx,
      sy,
      ex: g.x * ZOOM_START,
      ey: g.y * ZOOM_START + GY,
      size: g.size * ZOOM_START,
      color: g.color,
      delay: rng.uniform(0, 1 - GDUR),
      spikes: g.spikes,
      twinklePhase: rng.uniform(0, Math.PI * 2),
      curX: sx,
      curY: sy,
    };
  });

  // Poem text targets
  const targets: Array<[number, number]> = [];
  let ty = TEXT_Y + (PHRASE.length * LINE_H) / 2;
  for (const line of PHRASE) {
    let cols = -1;
    for (const ch of line) cols += ch === ' ' ? 3 : 6;
    let tx = (-cols * S_STEP) / 2;
    for (const ch of line) {
      if (ch === ' ') {
        tx += 3 * S_STEP;
        continue;
      }
      const rows = GLYPHS[ch].split('/');
      rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '#') {
            targets.push([tx + c * S_STEP, ty - r * S_STEP]);
          }
        }
      });
      tx += 6 * S_STEP;
    }
    ty -= LINE_H;
  }

  const textStars: TextStar[] = targets.map(([ex, ey], i) => {
    const delay = (i / targets.length) * (1 - LETTER_DUR);
    const sign = rng.choice([-1, 1]);
    const flight = hsvToRgb(rng.random(), 0.65, 1);
    const fh = (0.95 + (0.25 * (ex + 300)) / 600) % 1;
    const final = hsvToRgb(fh, 0.2, 1);
    return {
      ex,
      ey,
      delay,
      sign,
      flight,
      final,
      srcIdx: rng.randInt(0, galStars.length - 1),
      sx: null,
      sy: null,
    };
  });

  const glowSpec: Array<[number, number]> = [
    [175, 0.08],
    [135, 0.12],
    [100, 0.17],
    [76, 0.24],
    [56, 0.32],
    [40, 0.44],
    [28, 0.62],
    [18, 0.88],
  ];
  const glowLayers = glowSpec.map(([size, v], idx) => ({
    threshold: 0.45 + idx * 0.055,
    size: size * ZOOM_START,
    color: idx === glowSpec.length - 1 ? ([1.0, 0.95, 0.78] as RGB) : warmColor(v),
  }));

  return {
    bgStars,
    galStars,
    textStars,
    farGalaxies,
    deepStars,
    glowLayers,
    moonPos: { x: -345, y: 190, radius: 26 },
  };
}

export interface IntroRenderState {
  gp: number; // 0..1 galaxy formation
  tp: number; // 0..1 text formation
  zoom: number; // ZOOM_START .. ZOOM_END
  deepU: number; // 0..1 deep space + moon reveal
  timeSec: number;
}

export function renderGalaxyIntro(
  ctx: CanvasRenderingContext2D,
  scene: GalaxyScene,
  width: number,
  height: number,
  state: IntroRenderState
): void {
  const scale = Math.min(width / BASE_W, height / BASE_H);
  const cx = width / 2;
  const cy = height / 2;
  const toScreenX = (bx: number) => cx + bx * scale;
  const toScreenY = (by: number) => cy - by * scale;

  // Deep cosmic background radial gradient
  const bg = ctx.createRadialGradient(
    cx,
    cy - GY * scale,
    10,
    cx,
    cy,
    Math.max(width, height) * 0.75
  );
  bg.addColorStop(0, '#09091b');
  bg.addColorStop(0.55, '#040410');
  bg.addColorStop(1, '#020208');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Background twinkling stars
  for (const s of scene.bgStars) {
    const tw = 0.72 + 0.28 * Math.sin(state.timeSec * 1.9 + s.twinklePhase);
    drawRealStar(
      ctx,
      toScreenX(s.x),
      toScreenY(s.y),
      (s.size * 0.5 * scale) * (0.9 + 0.15 * tw),
      s.color,
      { spikes: s.spikes, alpha: tw }
    );
  }

  // Deep space layer (far galaxies, extra stars, blue cluster, glowing Moon)
  if (state.deepU > 0) {
    for (const fg of scene.farGalaxies) {
      if (fg.appearAt > state.deepU) continue;
      const fade = Math.min(1, (state.deepU - fg.appearAt) / 0.18);
      const fx = toScreenX(fg.x);
      const fy = toScreenY(fg.y);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-fg.ang);
      ctx.scale(1, fg.b / fg.a);
      drawSoftBloom(ctx, 0, 0, fg.a * 1.35 * scale, fg.outer, 0.55 * fade);
      drawSoftBloom(ctx, 0, 0, fg.a * 0.55 * scale, fg.inner, 0.9 * fade);
      ctx.restore();
    }

    // Blue open cluster soft reflection nebula glow
    if (state.deepU > 0.25) {
      const clusterAlpha = Math.min(1, (state.deepU - 0.25) / 0.45) * 0.2;
      drawSoftBloom(
        ctx,
        toScreenX(380),
        toScreenY(150),
        95 * scale,
        [0.35, 0.58, 1.0],
        clusterAlpha
      );
    }

    for (const ds of scene.deepStars) {
      if (ds.appearAt > state.deepU) continue;
      const fade = Math.min(1, (state.deepU - ds.appearAt) / 0.18);
      drawRealStar(
        ctx,
        toScreenX(ds.x),
        toScreenY(ds.y),
        ds.size * 0.5 * scale,
        ds.color,
        { spikes: ds.spikes, alpha: fade * 0.95 }
      );
    }

    // Featured luminous Crescent/Gibbous Moon appearing in the upper-left cosmos sky
    const moonFade = Math.min(1, state.deepU / 0.45);
    if (moonFade > 0.01) {
      drawRealMoon(
        ctx,
        toScreenX(scene.moonPos.x),
        toScreenY(scene.moonPos.y),
        scene.moonPos.radius * scale,
        {
          sunDirX: 0.78,
          sunDirY: 0.52,
          illumination: 0.72,
          haloAlpha: 0.36,
          opacity: moonFade,
        }
      );
    }
  }

  // Galaxy core warm glow layers (rescaled by current zoom around GY)
  const zFactor = state.zoom / ZOOM_START;
  const gCenterX = toScreenX(0);
  const gCenterY = toScreenY(GY);
  for (const g of scene.glowLayers) {
    if (state.gp < g.threshold) continue;
    const appear = Math.min(1, (state.gp - g.threshold) / 0.16);
    drawSoftBloom(
      ctx,
      gCenterX,
      gCenterY,
      (g.size * 0.55) * zFactor * scale,
      g.color,
      appear * 0.55
    );
  }

  // Galaxy spiral & bulge stars
  for (const st of scene.galStars) {
    const p = Math.max(0, Math.min(1, (state.gp - st.delay) / GDUR));
    let bx: number;
    let by: number;
    if (p <= 0) {
      bx = st.sx;
      by = st.sy;
    } else {
      const e = p * p * (3 - 2 * p);
      let x = st.sx + (st.ex - st.sx) * e;
      let y = st.sy + (st.ey - st.sy) * e;
      const a = (1 - e) * SWIRL;
      const dx = x;
      const dy = y - GY;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      x = dx * ca - dy * sa;
      y = GY + dx * sa + dy * ca;
      bx = x;
      by = y;
    }
    st.curX = bx;
    st.curY = by;

    // Rescale around (0, GY)
    const zx = bx * zFactor;
    const zy = GY + (by - GY) * zFactor;
    const tw = 0.8 + 0.2 * Math.sin(state.timeSec * 2.2 + st.twinklePhase);
    drawRealStar(
      ctx,
      toScreenX(zx),
      toScreenY(zy),
      st.size * 0.5 * zFactor * scale,
      st.color,
      {
        spikes: st.spikes,
        alpha: tw,
        glowScale: st.spikes ? 5.2 : 3.2,
      }
    );
  }

  // Poem text stars flying out from the galaxy
  if (state.tp > 0) {
    for (let i = 0; i < scene.textStars.length; i++) {
      const ts = scene.textStars[i];
      const p = (state.tp - ts.delay) / LETTER_DUR;
      if (p <= 0) break;
      const cp = Math.min(1, p);
      if (ts.sx === null || ts.sy === null) {
        const src = scene.galStars[ts.srcIdx];
        ts.sx = src.curX;
        ts.sy = src.curY;
      }
      const e = 1 - Math.pow(1 - cp, 3);
      const dx = ts.ex - ts.sx;
      const dy = ts.ey - ts.sy;
      const bend = 0.25 * ts.sign * Math.sin(Math.PI * e);
      const x = ts.sx + dx * e - dy * bend;
      const y = ts.sy + dy * e + dx * bend;
      const col: RGB = [
        ts.flight[0] + (ts.final[0] - ts.flight[0]) * e,
        ts.flight[1] + (ts.final[1] - ts.flight[1]) * e,
        ts.flight[2] + (ts.final[2] - ts.flight[2]) * e,
      ];
      const twinkle = 0.86 + 0.14 * Math.sin(state.timeSec * 3.1 + i * 0.43);
      const r = ((LETTER_DOT + 2.2 * (1 - e)) * 0.5) * scale;
      drawRealStar(ctx, toScreenX(x), toScreenY(y), r, col, {
        spikes: cp < 0.98 || i % 7 === 0,
        spikeStrength: cp < 0.98 ? 5.0 : 3.6,
        glowScale: 3.8,
        alpha: twinkle,
      });
    }
  }
}

/**
 * Captures the completed galaxy + poem + deep space stars so they pin seamlessly into 3D space at yaw=0, pitch=0.
 */
export function collectCompletedScene(scene: GalaxyScene): PinnedStar[] {
  const pts: PinnedStar[] = [];
  const zFactor = ZOOM_END / ZOOM_START;

  for (const s of scene.bgStars) {
    pts.push({
      cx: s.x,
      cy: s.y,
      radius: s.size * 0.5,
      color: s.color,
      spikes: s.spikes,
      twinkle: true,
    });
  }

  for (const fg of scene.farGalaxies) {
    pts.push({
      cx: fg.x,
      cy: fg.y,
      radius: fg.a * 0.75,
      color: fg.outer,
      spikes: false,
      twinkle: false,
      isBloom: true,
    });
    pts.push({
      cx: fg.x,
      cy: fg.y,
      radius: fg.a * 0.35,
      color: fg.inner,
      spikes: false,
      twinkle: false,
      isBloom: true,
    });
  }

  for (const ds of scene.deepStars) {
    pts.push({
      cx: ds.x,
      cy: ds.y,
      radius: ds.size * 0.5,
      color: ds.color,
      spikes: ds.spikes,
      twinkle: true,
    });
  }

  for (const g of scene.glowLayers) {
    pts.push({
      cx: 0,
      cy: GY,
      radius: g.size * 0.55 * zFactor,
      color: g.color,
      spikes: false,
      twinkle: false,
      isBloom: true,
    });
  }

  for (const st of scene.galStars) {
    const zx = st.ex * zFactor;
    const zy = GY + (st.ey - GY) * zFactor;
    pts.push({
      cx: zx,
      cy: zy,
      radius: Math.max(0.65, st.size * 0.5 * zFactor),
      color: st.color,
      spikes: st.spikes,
      twinkle: true,
    });
  }

  scene.textStars.forEach((ts, idx) => {
    pts.push({
      cx: ts.ex,
      cy: ts.ey,
      radius: LETTER_DOT * 0.5,
      color: ts.final,
      spikes: idx % 7 === 0,
      twinkle: true,
    });
  });

  return pts;
}
