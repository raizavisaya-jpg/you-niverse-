import { RGB } from './math';

interface SpectralSpriteSet {
  softHalo: HTMLCanvasElement;
  pinpointStar: HTMLCanvasElement;
  spikeStar: HTMLCanvasElement;
}

interface SpriteCache {
  buckets: SpectralSpriteSet[];
  moonSurface: HTMLCanvasElement;
}

// 10 pre-baked spectral color buckets for 60-120fps additive star rendering
const BUCKET_COLORS: RGB[] = [
  [1.0, 1.0, 1.0],     // 0: Pure White (A/F)
  [0.72, 0.86, 1.0],   // 1: Hot Blue-White (O/B)
  [0.48, 0.72, 1.0],   // 2: Deep Blue Cluster
  [1.0, 0.94, 0.76],   // 3: Warm Yellow-White (G)
  [1.0, 0.80, 0.48],   // 4: Golden Orange (K)
  [1.0, 0.62, 0.36],   // 5: Deep Amber/Red Giant (M)
  [1.0, 0.62, 0.84],   // 6: H-II Nebula Magenta-Pink
  [0.86, 0.88, 1.0],   // 7: Soft Pastel Lavender-White (poem)
  [1.0, 0.88, 0.94],   // 8: Soft Pastel Rose-White (poem)
  [0.84, 0.96, 1.0],   // 9: Soft Pastel Cyan-White (poem)
];

let cache: SpriteCache | null = null;

function createHaloCanvas(rgb: RGB, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const cr = Math.round(rgb[0] * 255);
  const cg = Math.round(rgb[1] * 255);
  const cb = Math.round(rgb[2] * 255);

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, `rgba(${cr},${cg},${cb},0.92)`);
  grad.addColorStop(0.22, `rgba(${cr},${cg},${cb},0.48)`);
  grad.addColorStop(0.55, `rgba(${cr},${cg},${cb},0.14)`);
  grad.addColorStop(1.0, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function createPinpointStarCanvas(rgb: RGB): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const cr = Math.round(rgb[0] * 255);
  const cg = Math.round(rgb[1] * 255);
  const cb = Math.round(rgb[2] * 255);

  // Tinted stellar corona + hot white core
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.11, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.24, `rgba(${cr},${cg},${cb},0.62)`);
  grad.addColorStop(0.52, `rgba(${cr},${cg},${cb},0.16)`);
  grad.addColorStop(1.0, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function createSpikeStarCanvas(rgb: RGB): HTMLCanvasElement {
  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const cr = Math.round(rgb[0] * 255);
  const cg = Math.round(rgb[1] * 255);
  const cb = Math.round(rgb[2] * 255);

  // Corona glow
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.55);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.12, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.28, `rgba(${cr},${cg},${cb},0.58)`);
  grad.addColorStop(0.6, `rgba(${cr},${cg},${cb},0.14)`);
  grad.addColorStop(1.0, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle: number, length: number, thickness: number, alpha: number) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);
    const rg = ctx.createLinearGradient(-length, 0, length, 0);
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
    rg.addColorStop(0.32, `rgba(${cr},${cg},${cb},${alpha * 0.4})`);
    rg.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    rg.addColorStop(0.68, `rgba(${cr},${cg},${cb},${alpha * 0.4})`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(0, 0, length, thickness, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Primary 4-point optical diffraction spikes
  drawRay(0, half * 0.94, 1.9, 0.96);
  drawRay(Math.PI / 2, half * 0.94, 1.9, 0.96);
  // Subtle diagonal secondary rays
  drawRay(Math.PI / 4, half * 0.44, 1.1, 0.34);
  drawRay(-Math.PI / 4, half * 0.44, 1.1, 0.34);

  return c;
}

function createMoonSurfaceTexture(): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const base = ctx.createRadialGradient(
    half * 0.85,
    half * 0.8,
    size * 0.05,
    half,
    half,
    half
  );
  base.addColorStop(0, '#f4f1ea');
  base.addColorStop(0.65, '#dcd7cc');
  base.addColorStop(1, '#b6b0a4');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.clip();

  const maria: Array<[number, number, number, number, number, number]> = [
    [0.34, 0.32, 0.22, 0.16, -0.3, 0.26],
    [0.52, 0.36, 0.16, 0.14, 0.2, 0.24],
    [0.64, 0.48, 0.17, 0.13, -0.4, 0.27],
    [0.74, 0.44, 0.1, 0.12, 0.1, 0.25],
    [0.24, 0.5, 0.18, 0.26, 0.15, 0.23],
    [0.44, 0.58, 0.13, 0.1, -0.2, 0.18],
    [0.62, 0.64, 0.11, 0.08, 0.4, 0.2],
  ];

  for (const [nx, ny, rx, ry, rot, alpha] of maria) {
    ctx.save();
    ctx.translate(nx * size, ny * size);
    ctx.rotate(rot);
    const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry) * size);
    mg.addColorStop(0, `rgba(92, 90, 96, ${alpha})`);
    mg.addColorStop(0.65, `rgba(105, 102, 108, ${alpha * 0.65})`);
    mg.addColorStop(1, 'rgba(120, 118, 122, 0)');
    ctx.fillStyle = mg;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 65; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 2 + Math.pow(rand(), 2.2) * 14;
    ctx.fillStyle = `rgba(82, 80, 86, ${0.08 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 252, 244, ${0.12 + rand() * 0.14})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx - r * 0.12, cy - r * 0.12, r * 0.9, Math.PI * 0.85, Math.PI * 1.85);
    ctx.stroke();
  }

  const tychoX = size * 0.45;
  const tychoY = size * 0.78;
  const rayGrad = ctx.createRadialGradient(tychoX, tychoY, 1, tychoX, tychoY, size * 0.25);
  rayGrad.addColorStop(0, 'rgba(255, 254, 248, 0.35)');
  rayGrad.addColorStop(0.25, 'rgba(255, 252, 242, 0.1)');
  rayGrad.addColorStop(1, 'rgba(255, 252, 242, 0)');
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.arc(tychoX, tychoY, size * 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return c;
}

function getCache(): SpriteCache {
  if (!cache) {
    cache = {
      buckets: BUCKET_COLORS.map((rgb) => ({
        softHalo: createHaloCanvas(rgb, 96),
        pinpointStar: createPinpointStarCanvas(rgb),
        spikeStar: createSpikeStarCanvas(rgb),
      })),
      moonSurface: createMoonSurfaceTexture(),
    };
  }
  return cache;
}

function pickBucketIndex(rgb: RGB): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  // Normalize brightness when matching hue/tint
  const maxC = Math.max(rgb[0], rgb[1], rgb[2], 0.01);
  const nr = rgb[0] / maxC;
  const ng = rgb[1] / maxC;
  const nb = rgb[2] / maxC;

  for (let i = 0; i < BUCKET_COLORS.length; i++) {
    const b = BUCKET_COLORS[i];
    const d =
      (nr - b[0]) * (nr - b[0]) +
      (ng - b[1]) * (ng - b[1]) +
      (nb - b[2]) * (nb - b[2]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export interface StarRenderOptions {
  spikes?: boolean;
  spikeStrength?: number;
  glowScale?: number;
  alpha?: number;
  angle?: number;
}

/**
 * Renders a real glowing star using pre-baked additive spectral sprites (60+ fps).
 */
export function drawRealStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: RGB,
  opts: StarRenderOptions = {}
): void {
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01 || radius <= 0.05) return;

  const { buckets } = getCache();
  const lum = Math.max(color[0], color[1], color[2]);
  const spriteSet = buckets[pickBucketIndex(color)];
  const effAlpha = Math.min(1, alpha * (0.45 + 0.55 * lum));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = effAlpha;

  if (opts.spikes || radius >= 1.65) {
    const spikeR = Math.max(6, radius * (opts.spikeStrength ?? 6.2));
    if (opts.angle) {
      ctx.translate(x, y);
      ctx.rotate(opts.angle);
      ctx.drawImage(spriteSet.spikeStar, -spikeR, -spikeR, spikeR * 2, spikeR * 2);
    } else {
      ctx.drawImage(
        spriteSet.spikeStar,
        x - spikeR,
        y - spikeR,
        spikeR * 2,
        spikeR * 2
      );
    }
  } else {
    const glowScale = opts.glowScale ?? 3.8;
    const starR = Math.max(2.2, radius * glowScale);
    ctx.drawImage(
      spriteSet.pinpointStar,
      x - starR,
      y - starR,
      starR * 2,
      starR * 2
    );
  }

  ctx.restore();
}

/**
 * Draws a fast, luminous soft glow (for galaxy cores, nebulae, and solar corona).
 */
export function drawSoftBloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: RGB,
  alpha: number
): void {
  if (alpha <= 0.005 || radius <= 0.5) return;
  const { buckets } = getCache();
  const spriteSet = buckets[pickBucketIndex(color)];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(spriteSet.softHalo, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export interface MoonRenderOptions {
  sunDirX?: number;
  sunDirY?: number;
  illumination?: number;
  haloAlpha?: number;
  opacity?: number;
}

export function drawRealMoon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  opts: MoonRenderOptions = {}
): void {
  const opacity = opts.opacity ?? 1;
  if (opacity <= 0.01 || radius <= 0.4) return;

  const { moonSurface } = getCache();
  const lx = opts.sunDirX ?? -0.78;
  const ly = opts.sunDirY ?? -0.55;
  const illum = opts.illumination ?? 0.84;
  const haloAlpha = (opts.haloAlpha ?? 0.34) * opacity;

  if (radius >= 2.5) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const haloR = radius * 3.8;
    const halo = ctx.createRadialGradient(x, y, radius * 0.65, x, y, haloR);
    halo.addColorStop(0, `rgba(232, 238, 255, ${(haloAlpha * 0.75).toFixed(3)})`);
    halo.addColorStop(0.28, `rgba(195, 212, 248, ${(haloAlpha * 0.32).toFixed(3)})`);
    halo.addColorStop(0.62, `rgba(140, 165, 220, ${(haloAlpha * 0.1).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(110, 135, 200, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.drawImage(moonSurface, x - radius, y - radius, radius * 2, radius * 2);

  if (illum < 0.99) {
    const angle = Math.atan2(ly, lx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const terminatorWidth = Math.abs(2 * illum - 1) * radius;
    ctx.fillStyle = 'rgba(6, 8, 18, 0.91)';
    ctx.beginPath();
    ctx.arc(0, 0, radius + 1, Math.PI / 2, -Math.PI / 2, false);
    if (illum >= 0.5) {
      ctx.ellipse(0, 0, terminatorWidth, radius + 1, 0, -Math.PI / 2, Math.PI / 2, true);
    } else {
      ctx.ellipse(0, 0, terminatorWidth, radius + 1, 0, -Math.PI / 2, Math.PI / 2, false);
    }
    ctx.closePath();
    ctx.fill();

    const penGrad = ctx.createLinearGradient(-radius, 0, radius, 0);
    penGrad.addColorStop(0, 'rgba(5, 7, 16, 0.35)');
    penGrad.addColorStop(0.55, 'rgba(10, 14, 28, 0.05)');
    penGrad.addColorStop(1, 'rgba(255, 250, 238, 0.14)');
    ctx.fillStyle = penGrad;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);

    ctx.restore();
  }

  const limb = ctx.createRadialGradient(x, y, radius * 0.65, x, y, radius);
  limb.addColorStop(0, 'rgba(0,0,0,0)');
  limb.addColorStop(1, 'rgba(5, 7, 18, 0.38)');
  ctx.fillStyle = limb;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  ctx.restore();
}

export function drawPlanetDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  litHex: string,
  darkHex: string,
  sunDirX: number,
  sunDirY: number,
  phaseCos: number,
  name: string
): void {
  if (radius < 0.5) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = darkHex;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  const lightOffset = radius * 0.45 * (1 - Math.max(-0.5, phaseCos) * 0.35);
  const lx = x + sunDirX * lightOffset;
  const ly = y + sunDirY * lightOffset;
  const grad = ctx.createRadialGradient(lx, ly, radius * 0.08, x, y, radius * 1.15);
  grad.addColorStop(0, litHex);
  grad.addColorStop(0.58, litHex);
  grad.addColorStop(0.86, darkHex);
  grad.addColorStop(1, darkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  if (radius >= 4.5) {
    if (name === 'Jupiter') {
      ctx.fillStyle = 'rgba(135, 86, 48, 0.34)';
      ctx.fillRect(x - radius, y - radius * 0.38, radius * 2, radius * 0.16);
      ctx.fillRect(x - radius, y + radius * 0.12, radius * 2, radius * 0.18);
      ctx.fillStyle = 'rgba(248, 224, 190, 0.25)';
      ctx.fillRect(x - radius, y - radius * 0.1, radius * 2, radius * 0.14);
    } else if (name === 'Saturn') {
      ctx.fillStyle = 'rgba(164, 140, 88, 0.26)';
      ctx.fillRect(x - radius, y - radius * 0.22, radius * 2, radius * 0.18);
    } else if (name === 'Earth') {
      ctx.fillStyle = 'rgba(92, 168, 114, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x - radius * 0.18, y - radius * 0.12, radius * 0.32, radius * 0.22, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + radius * 0.26, y + radius * 0.14, radius * 0.2, radius * 0.28, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 250, 255, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y - radius * 0.86, radius * 0.48, radius * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (name === 'Mars') {
      ctx.fillStyle = 'rgba(245, 238, 232, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y - radius * 0.88, radius * 0.35, radius * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (radius >= 3.5) {
    const rim = ctx.createRadialGradient(x, y, radius * 0.72, x, y, radius);
    rim.addColorStop(0, 'rgba(255,255,255,0)');
    rim.addColorStop(1, name === 'Earth' ? 'rgba(110, 180, 255, 0.28)' : 'rgba(255,255,255,0.08)');
    ctx.fillStyle = rim;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  ctx.restore();
}
