export type Vec3 = [number, number, number];
export type RGB = [number, number, number]; // 0..1

export class SeededRNG {
  private state: number;
  private spare: number | null = null;

  constructor(seed = 7) {
    this.state = seed >>> 0;
  }

  random(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  uniform(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  randInt(min: number, maxInclusive: number): number {
    return Math.floor(this.random() * (maxInclusive - min + 1)) + min;
  }

  choice<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.random() * arr.length)];
  }

  gauss(mean = 0, std = 1): number {
    if (this.spare !== null) {
      const val = this.spare;
      this.spare = null;
      return mean + std * val;
    }
    let u = 0;
    let v = 0;
    let s = 0;
    do {
      u = this.random() * 2 - 1;
      v = this.random() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    const mul = Math.sqrt((-2.0 * Math.log(s)) / s);
    this.spare = v * mul;
    return mean + std * (u * mul);
  }
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const hh = ((h % 1) + 1) % 1;
  const i = Math.floor(hh * 6);
  const f = hh * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0:
      return [v, t, p];
    case 1:
      return [q, v, p];
    case 2:
      return [p, v, t];
    case 3:
      return [p, q, v];
    case 4:
      return [t, p, v];
    default:
      return [v, p, q];
  }
}

export function hexToRgb(hex: string): RGB {
  if (hex.startsWith('#') && hex.length === 7) {
    return [
      parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255,
    ];
  }
  return [1, 1, 1];
}

export function rgbToCss(rgb: RGB, alpha = 1): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
  if (alpha >= 0.999) {
    return `rgb(${r},${g},${b})`;
  }
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

export function warmColor(v: number): RGB {
  return hsvToRgb(0.11, 0.4, v);
}

export type StarKind = 'field' | 'young' | 'old' | 'hii';

export function starColor(rng: SeededRNG, kind: StarKind = 'field', v = 1.0): RGB {
  let h = 0;
  let s = 0;
  if (kind === 'young') {
    [h, s] = rng.choice([
      [0.6, 0.38],
      [0.62, 0.26],
      [0.58, 0.16],
      [0.0, 0.0],
    ]);
  } else if (kind === 'old') {
    [h, s] = rng.choice([
      [0.1, 0.45],
      [0.08, 0.55],
      [0.12, 0.3],
      [0.06, 0.6],
    ]);
  } else if (kind === 'hii') {
    h = 0.93;
    s = 0.48;
  } else {
    [h, s] = rng.choice([
      [0.0, 0.0],
      [0.0, 0.0],
      [0.0, 0.0],
      [0.6, 0.24],
      [0.6, 0.24],
      [0.12, 0.25],
      [0.12, 0.25],
      [0.12, 0.25],
      [0.07, 0.5],
      [0.07, 0.5],
      [0.03, 0.55],
    ]);
  }
  return hsvToRgb(h, s, v);
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scale3(v: Vec3, k: number): Vec3 {
  return [v[0] * k, v[1] * k, v[2] * k];
}

export function normalize3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function lin(...pairs: Array<[number, Vec3]>): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const [k, v] of pairs) {
    x += k * v[0];
    y += k * v[1];
    z += k * v[2];
  }
  return [x, y, z];
}

export interface CameraBasis {
  cy: number;
  sy: number;
  cp: number;
  sp: number;
}

export function makeCameraBasis(yaw: number, pitch: number): CameraBasis {
  return {
    cy: Math.cos(yaw),
    sy: Math.sin(yaw),
    cp: Math.cos(pitch),
    sp: Math.sin(pitch),
  };
}

export function projectPoint(p: Vec3, cam: CameraBasis): Vec3 {
  const x1 = p[0] * cam.cy - p[2] * cam.sy;
  const z1 = p[0] * cam.sy + p[2] * cam.cy;
  const y2 = p[1] * cam.cp - z1 * cam.sp;
  const z2 = p[1] * cam.sp + z1 * cam.cp;
  return [x1, y2, z2];
}

/**
 * Solves Kepler's equation M = E - e * sin(E) using Newton-Raphson.
 */
export function solveKepler(meanAnomaly: number, eccentricity: number): number {
  const M = ((meanAnomaly % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let E = eccentricity > 0.8 ? Math.PI : M + eccentricity * Math.sin(M);
  for (let i = 0; i < 8; i++) {
    const f = E - eccentricity * Math.sin(E) - M;
    const fp = 1 - eccentricity * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-7) break;
  }
  return E;
}

export interface OrbitalElements {
  semiMajorAu: number;
  visualRadius: number;
  eccentricity: number;
  inclinationDeg: number;
  ascendingNodeDeg: number;
  argPerihelionDeg: number;
  meanAnomaly0Deg: number;
  periodYears: number;
}

const DEG2RAD = Math.PI / 180;

/**
 * Computes orbital position in local ecliptic plane basis (e1 = vernal equinox, e2 = 90deg east, n = ecliptic north)
 */
export function keplerLocalOffset(
  el: OrbitalElements,
  tYears: number,
  e1: Vec3,
  e2: Vec3,
  n: Vec3
): Vec3 {
  const M =
    el.meanAnomaly0Deg * DEG2RAD + (tYears * 2 * Math.PI) / el.periodYears;
  const E = solveKepler(M, el.eccentricity);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(1 - el.eccentricity * el.eccentricity);

  // Orbital plane coordinates scaled to visual radius
  const xOrb = el.visualRadius * (cosE - el.eccentricity);
  const yOrb = el.visualRadius * sqrtOneMinusE2 * sinE;

  // Rotate by argument of perihelion (w), inclination (i), longitude of ascending node (O)
  const w = el.argPerihelionDeg * DEG2RAD;
  const inc = el.inclinationDeg * DEG2RAD;
  const O = el.ascendingNodeDeg * DEG2RAD;

  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const cO = Math.cos(O);
  const sO = Math.sin(O);

  const x1 = xOrb * cw - yOrb * sw;
  const y1 = xOrb * sw + yOrb * cw;

  const x2 = x1;
  const y2 = y1 * ci;
  const z2 = y1 * si;

  const px = x2 * cO - y2 * sO;
  const py = x2 * sO + y2 * cO;
  const pz = z2;

  return lin([px, e1], [py, e2], [pz, n]);
}
