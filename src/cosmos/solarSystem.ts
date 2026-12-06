import {
  CameraBasis,
  cross,
  dot3,
  keplerLocalOffset,
  lin,
  normalize3,
  OrbitalElements,
  projectPoint,
  RGB,
  SeededRNG,
  sub3,
  Vec3,
} from './math';
import {
  drawPlanetDisc,
  drawRealMoon,
  drawSoftBloom,
} from './starRenderer';

export const SUN_AT: [number, number] = [1.3, 0.2];
export const SS_DIST = 3.0;
export const INCL = 1.05;
export const ROLL = 0.28;
export const EARTH_YEAR_SEC = 24.0; // real-time scale: 24s per Earth year
export const SUN_RADIUS = 0.058;

export const SUN_FORWARD: Vec3 = [
  Math.sin(SUN_AT[0]) * Math.cos(SUN_AT[1]),
  Math.sin(SUN_AT[1]),
  Math.cos(SUN_AT[0]) * Math.cos(SUN_AT[1]),
];

export interface PlanetSpec {
  name: string;
  subtitle: string;
  litColor: string;
  darkColor: string;
  visualSize: number;
  hasRing: boolean;
  axialTiltDeg: number;
  orbital: OrbitalElements;
  orbitalVelocityKms: number;
}

/**
 * Calibrated astronomical visual radius mapping from semi-major axis (AU):
 * preserves inner-planet spacing while keeping outer gas/ice giants in true relative order.
 */
function mapAuToVisual(au: number): number {
  return 0.088 + 0.145 * Math.pow(au, 0.56);
}

/**
 * Real astronomical Keplerian orbital elements (J2000 reference epoch)
 * Semi-major axes (AU), eccentricities (e), orbital inclinations (i),
 * ascending nodes (Ω), arguments of perihelion (ω), and exact periods (T = a^1.5).
 */
export const PLANET_SPECS: PlanetSpec[] = [
  {
    name: 'Mercury',
    subtitle: 'Innermost rocky planet',
    litColor: '#c4bdb3',
    darkColor: '#3f3b37',
    visualSize: 0.0085,
    hasRing: false,
    axialTiltDeg: 0.03,
    orbitalVelocityKms: 47.36,
    orbital: {
      semiMajorAu: 0.3871,
      visualRadius: mapAuToVisual(0.3871),
      eccentricity: 0.2056,
      inclinationDeg: 7.0,
      ascendingNodeDeg: 48.33,
      argPerihelionDeg: 29.12,
      meanAnomaly0Deg: 174.79,
      periodYears: 0.24085,
    },
  },
  {
    name: 'Venus',
    subtitle: 'Dense sulfuric cloud world',
    litColor: '#f1d7a4',
    darkColor: '#5d4d35',
    visualSize: 0.0135,
    hasRing: false,
    axialTiltDeg: 177.36,
    orbitalVelocityKms: 35.02,
    orbital: {
      semiMajorAu: 0.7233,
      visualRadius: mapAuToVisual(0.7233),
      eccentricity: 0.0068,
      inclinationDeg: 3.39,
      ascendingNodeDeg: 76.68,
      argPerihelionDeg: 54.88,
      meanAnomaly0Deg: 50.12,
      periodYears: 0.6152,
    },
  },
  {
    name: 'Earth',
    subtitle: 'Home world & lunar companion',
    litColor: '#589bf2',
    darkColor: '#10244a',
    visualSize: 0.0145,
    hasRing: false,
    axialTiltDeg: 23.44,
    orbitalVelocityKms: 29.78,
    orbital: {
      semiMajorAu: 1.0,
      visualRadius: mapAuToVisual(1.0),
      eccentricity: 0.0167,
      inclinationDeg: 0.0,
      ascendingNodeDeg: -11.26,
      argPerihelionDeg: 114.21,
      meanAnomaly0Deg: 357.53,
      periodYears: 1.00002,
    },
  },
  {
    name: 'Mars',
    subtitle: 'Iron-oxide terrestrial world',
    litColor: '#dc6b44',
    darkColor: '#4e2012',
    visualSize: 0.011,
    hasRing: false,
    axialTiltDeg: 25.19,
    orbitalVelocityKms: 24.07,
    orbital: {
      semiMajorAu: 1.5237,
      visualRadius: mapAuToVisual(1.5237),
      eccentricity: 0.0934,
      inclinationDeg: 1.85,
      ascendingNodeDeg: 49.56,
      argPerihelionDeg: 286.5,
      meanAnomaly0Deg: 19.39,
      periodYears: 1.88082,
    },
  },
  {
    name: 'Jupiter',
    subtitle: 'Largest gas giant',
    litColor: '#e2bd91',
    darkColor: '#513f2c',
    visualSize: 0.038,
    hasRing: false,
    axialTiltDeg: 3.13,
    orbitalVelocityKms: 13.07,
    orbital: {
      semiMajorAu: 5.2044,
      visualRadius: mapAuToVisual(5.2044),
      eccentricity: 0.0489,
      inclinationDeg: 1.31,
      ascendingNodeDeg: 100.46,
      argPerihelionDeg: 273.87,
      meanAnomaly0Deg: 20.02,
      periodYears: 11.8626,
    },
  },
  {
    name: 'Saturn',
    subtitle: 'Ringed gas giant',
    litColor: '#ecd9a2',
    darkColor: '#5a4e33',
    visualSize: 0.032,
    hasRing: true,
    axialTiltDeg: 26.73,
    orbitalVelocityKms: 9.68,
    orbital: {
      semiMajorAu: 9.5826,
      visualRadius: mapAuToVisual(9.5826),
      eccentricity: 0.0565,
      inclinationDeg: 2.49,
      ascendingNodeDeg: 113.67,
      argPerihelionDeg: 339.39,
      meanAnomaly0Deg: 317.02,
      periodYears: 29.4475,
    },
  },
  {
    name: 'Uranus',
    subtitle: 'Tilted ice giant',
    litColor: '#a7e6eb',
    darkColor: '#2e5157',
    visualSize: 0.021,
    hasRing: false,
    axialTiltDeg: 97.77,
    orbitalVelocityKms: 6.8,
    orbital: {
      semiMajorAu: 19.2012,
      visualRadius: mapAuToVisual(19.2012),
      eccentricity: 0.0457,
      inclinationDeg: 0.77,
      ascendingNodeDeg: 74.01,
      argPerihelionDeg: 96.99,
      meanAnomaly0Deg: 142.24,
      periodYears: 84.0168,
    },
  },
  {
    name: 'Neptune',
    subtitle: 'Outermost ice giant',
    litColor: '#567df0',
    darkColor: '#132459',
    visualSize: 0.02,
    hasRing: false,
    axialTiltDeg: 28.32,
    orbitalVelocityKms: 5.43,
    orbital: {
      semiMajorAu: 30.047,
      visualRadius: mapAuToVisual(30.047),
      eccentricity: 0.0113,
      inclinationDeg: 1.77,
      ascendingNodeDeg: 131.78,
      argPerihelionDeg: 276.34,
      meanAnomaly0Deg: 256.23,
      periodYears: 164.791,
    },
  },
];

export const EARTH_MOON_ORBIT: OrbitalElements = {
  semiMajorAu: 0.00257,
  visualRadius: 0.037, // clearly visible lunar orbit around Earth
  eccentricity: 0.0549,
  inclinationDeg: 5.145,
  ascendingNodeDeg: 125.08,
  argPerihelionDeg: 318.15,
  meanAnomaly0Deg: 135.27,
  periodYears: 0.074801, // 27.3217 days sidereal orbital period
};

interface Asteroid {
  orbital: OrbitalElements;
  size: number;
  brightness: number;
}

export interface ScreenBodyHit {
  id: string;
  name: string;
  subtitle: string;
  screenX: number;
  screenY: number;
  screenRadius: number;
  semiMajorAu: number;
  periodYears: number;
  eccentricity: number;
  inclinationDeg: number;
  velocityKms: number;
}

export interface SolarSystem {
  center: Vec3;
  e1: Vec3;
  e2: Vec3;
  n: Vec3;
  saturnG1: Vec3;
  saturnG2: Vec3;
  asteroids: Asteroid[];
  orbitSamples: Vec3[][];
  screenHits: ScreenBodyHit[];
}

export function createSolarSystem(): SolarSystem {
  const rng = new SeededRNG(31415);
  const a = SUN_AT[0];
  const f = SUN_FORWARD;
  const rt: Vec3 = [Math.cos(a), 0, -Math.sin(a)];
  const up = cross(f, rt);
  const p1 = lin([Math.cos(ROLL), rt], [Math.sin(ROLL), up]);
  const p2 = lin([-Math.sin(ROLL), rt], [Math.cos(ROLL), up]);

  const e1 = normalize3(p1);
  const e2 = normalize3(lin([Math.cos(INCL), p2], [Math.sin(INCL), f]));
  const n = normalize3(cross(e1, e2));
  const center = lin([SS_DIST, f]);

  // Saturn ring plane tilted ~26.73 deg relative to ecliptic
  const saturnTilt = (26.73 * Math.PI) / 180;
  const saturnG1 = e1;
  const saturnG2 = normalize3(
    lin([Math.cos(saturnTilt), e2], [Math.sin(saturnTilt), n])
  );

  // Main Asteroid Belt between 2.15 AU (Mars-side) and 3.28 AU (Jupiter-side)
  const asteroids: Asteroid[] = [];
  for (let i = 0; i < 320; i++) {
    const au = rng.uniform(2.15, 3.28);
    const periodYears = Math.pow(au, 1.5);
    asteroids.push({
      orbital: {
        semiMajorAu: au,
        visualRadius: mapAuToVisual(au),
        eccentricity: rng.uniform(0.01, 0.14),
        inclinationDeg: rng.gauss(0, 4.5),
        ascendingNodeDeg: rng.uniform(0, 360),
        argPerihelionDeg: rng.uniform(0, 360),
        meanAnomaly0Deg: rng.uniform(0, 360),
        periodYears,
      },
      size: rng.uniform(0.55, 1.15),
      brightness: rng.uniform(0.32, 0.68),
    });
  }

  // Smooth pre-computed Keplerian ellipse points (only drawn if user explicitly enables orbit guides)
  const orbitSamples: Vec3[][] = PLANET_SPECS.map((spec) => {
    const pts: Vec3[] = [];
    const steps = 128;
    for (let k = 0; k <= steps; k++) {
      const fracYears = (k / steps) * spec.orbital.periodYears;
      const offset = keplerLocalOffset(spec.orbital, fracYears, e1, e2, n);
      pts.push([
        center[0] + offset[0],
        center[1] + offset[1],
        center[2] + offset[2],
      ]);
    }
    return pts;
  });

  return {
    center,
    e1,
    e2,
    n,
    saturnG1,
    saturnG2,
    asteroids,
    orbitSamples,
    screenHits: [],
  };
}

function drawSaturnRingHalf(
  ctx: CanvasRenderingContext2D,
  saturnPos3D: Vec3,
  zSaturn: number,
  g1: Vec3,
  g2: Vec3,
  cam: CameraBasis,
  focal: number,
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  drawBackHalf: boolean
): void {
  const N = 64;
  // Draw multiple concentric translucent ring bands (C, B, A rings, leaving Cassini gap)
  const bands: Array<[number, number, string, number]> = [
    [innerR, innerR + (outerR - innerR) * 0.18, 'rgba(182, 165, 134, 0.34)', 1.2],
    [innerR + (outerR - innerR) * 0.22, innerR + (outerR - innerR) * 0.62, 'rgba(226, 206, 166, 0.78)', 2.4],
    [innerR + (outerR - innerR) * 0.69, outerR, 'rgba(202, 185, 148, 0.56)', 1.6],
  ];

  for (const [r0, r1, strokeCol, widthScale] of bands) {
    const rm = (r0 + r1) * 0.5;
    const pts: Array<{ x: number; y: number; z: number }> = [];
    let valid = true;
    for (let k = 0; k < N; k++) {
      const t = (2 * Math.PI * k) / N;
      const q = lin([1, saturnPos3D], [rm * Math.cos(t), g1], [rm * Math.sin(t), g2]);
      const p = projectPoint(q, cam);
      if (p[2] < 0.2) {
        valid = false;
        break;
      }
      pts.push({
        x: cx + (focal * p[0]) / p[2],
        y: cy - (focal * p[1]) / p[2],
        z: p[2],
      });
    }
    if (!valid) continue;

    ctx.save();
    ctx.strokeStyle = strokeCol;
    const bandWidth = Math.max(1.0, (((r1 - r0) * focal) / zSaturn) * widthScale * 0.72);
    ctx.lineWidth = bandWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let inStroke = false;
    for (let k = 0; k <= N; k++) {
      const pt = pts[k % N];
      const isBack = pt.z >= zSaturn;
      if (isBack === drawBackHalf) {
        if (!inStroke) {
          ctx.moveTo(pt.x, pt.y);
          inStroke = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      } else {
        inStroke = false;
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

export function renderSolarSystem(
  ctx: CanvasRenderingContext2D,
  ss: SolarSystem,
  cam: CameraBasis,
  focal: number,
  width: number,
  height: number,
  tYears: number,
  options: { showLabels: boolean; showOrbitGuides: boolean; selectedBodyId: string | null }
): void {
  const cx = width / 2;
  const cy = height / 2;
  ss.screenHits = [];

  // Optional smooth Keplerian orbital ellipse guides (OFF by default -> zero visible grid lines!)
  if (options.showOrbitGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 152, 196, 0.16)';
    ctx.lineWidth = 1;
    for (const ringPts of ss.orbitSamples) {
      let ok = true;
      ctx.beginPath();
      for (let i = 0; i < ringPts.length; i++) {
        const p = projectPoint(ringPts[i], cam);
        if (p[2] < 0.2) {
          ok = false;
          break;
        }
        const sx = cx + (focal * p[0]) / p[2];
        const sy = cy - (focal * p[1]) / p[2];
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      if (ok) {
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Asteroid Belt (320 rocky fragments with accurate Keplerian T = a^1.5)
  for (const ast of ss.asteroids) {
    const off = keplerLocalOffset(ast.orbital, tYears, ss.e1, ss.e2, ss.n);
    const pos: Vec3 = [ss.center[0] + off[0], ss.center[1] + off[1], ss.center[2] + off[2]];
    const p = projectPoint(pos, cam);
    if (p[2] < 0.2) continue;
    const sx = cx + (focal * p[0]) / p[2];
    const sy = cy - (focal * p[1]) / p[2];
    if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

    const r = ast.size * Math.min(1.5, focal / 520);
    const col: RGB = [ast.brightness, ast.brightness * 0.94, ast.brightness * 0.86];
    ctx.fillStyle = `rgba(${Math.round(col[0] * 255)},${Math.round(col[1] * 255)},${Math.round(col[2] * 255)},0.75)`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Compute Sun 3D & screen position
  const sunCam = projectPoint(ss.center, cam);
  const sunOk = sunCam[2] > 0.2;
  const sunScreenX = sunOk ? cx + (focal * sunCam[0]) / sunCam[2] : 0;
  const sunScreenY = sunOk ? cy - (focal * sunCam[1]) / sunCam[2] : 0;

  // Build depth-sorted draw queue (Sun, 8 planets, Earth's Moon)
  type QueueItem =
    | { kind: 'sun'; z: number }
    | { kind: 'planet'; z: number; spec: PlanetSpec; pos3D: Vec3; camPos: Vec3 }
    | { kind: 'moon'; z: number; pos3D: Vec3; camPos: Vec3 };

  const queue: QueueItem[] = [];
  if (sunOk) {
    queue.push({ kind: 'sun', z: sunCam[2] });
  }

  let earthPos3D: Vec3 | null = null;
  for (const spec of PLANET_SPECS) {
    const off = keplerLocalOffset(spec.orbital, tYears, ss.e1, ss.e2, ss.n);
    const pos3D: Vec3 = [ss.center[0] + off[0], ss.center[1] + off[1], ss.center[2] + off[2]];
    if (spec.name === 'Earth') earthPos3D = pos3D;
    const camPos = projectPoint(pos3D, cam);
    if (camPos[2] > 0.2) {
      queue.push({ kind: 'planet', z: camPos[2], spec, pos3D, camPos });
    }
  }

  // Earth's Moon orbiting Earth accurately
  if (earthPos3D) {
    const moonOff = keplerLocalOffset(EARTH_MOON_ORBIT, tYears, ss.e1, ss.e2, ss.n);
    const moonPos3D: Vec3 = [
      earthPos3D[0] + moonOff[0],
      earthPos3D[1] + moonOff[1],
      earthPos3D[2] + moonOff[2],
    ];
    const moonCam = projectPoint(moonPos3D, cam);
    if (moonCam[2] > 0.2) {
      queue.push({ kind: 'moon', z: moonCam[2], pos3D: moonPos3D, camPos: moonCam });
    }
  }

  // Painter's algorithm: far to near
  queue.sort((a, b) => b.z - a.z);

  for (const item of queue) {
    if (item.kind === 'sun') {
      if (
        sunScreenX < -120 ||
        sunScreenX > width + 120 ||
        sunScreenY < -120 ||
        sunScreenY > height + 120
      ) {
        continue;
      }
      const rs = (SUN_RADIUS * focal) / item.z;
      drawSoftBloom(ctx, sunScreenX, sunScreenY, rs * 4.4, [1.0, 0.62, 0.18], 0.25);
      drawSoftBloom(ctx, sunScreenX, sunScreenY, rs * 2.4, [1.0, 0.78, 0.34], 0.55);
      drawSoftBloom(ctx, sunScreenX, sunScreenY, rs * 1.4, [1.0, 0.92, 0.68], 0.9);
      const sunCore = ctx.createRadialGradient(
        sunScreenX,
        sunScreenY,
        0,
        sunScreenX,
        sunScreenY,
        rs
      );
      sunCore.addColorStop(0, '#fffbe6');
      sunCore.addColorStop(0.65, '#ffdf78');
      sunCore.addColorStop(1, '#f59f28');
      ctx.fillStyle = sunCore;
      ctx.beginPath();
      ctx.arc(sunScreenX, sunScreenY, Math.max(2, rs), 0, Math.PI * 2);
      ctx.fill();

      ss.screenHits.push({
        id: 'Sun',
        name: 'Sun',
        subtitle: 'G2V main-sequence star',
        screenX: sunScreenX,
        screenY: sunScreenY,
        screenRadius: Math.max(12, rs * 1.4),
        semiMajorAu: 0,
        periodYears: 0,
        eccentricity: 0,
        inclinationDeg: 0,
        velocityKms: 0,
      });

      if (options.showLabels) {
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(255, 224, 150, 0.85)';
        ctx.textAlign = 'center';
        ctx.fillText('Sun', sunScreenX, sunScreenY + rs * 1.25 + 14);
      }
    } else if (item.kind === 'planet') {
      const px = cx + (focal * item.camPos[0]) / item.camPos[2];
      const py = cy - (focal * item.camPos[1]) / item.camPos[2];
      if (px < -80 || px > width + 80 || py < -80 || py > height + 80) continue;

      const rp = Math.max(1.8, (item.spec.visualSize * focal) / item.camPos[2]);

      // 3D sun direction & phase angle
      const toSun3D = normalize3(sub3(ss.center, item.pos3D));
      const toCam3D = normalize3(sub3([0, 0, 0], item.pos3D));
      const phaseCos = dot3(toSun3D, toCam3D);

      let ux = -0.7;
      let uy = -0.4;
      if (sunOk) {
        const dx = sunScreenX - px;
        const dy = sunScreenY - py;
        const n = Math.hypot(dx, dy) || 1;
        ux = dx / n;
        uy = dy / n;
      }

      if (item.spec.hasRing) {
        drawSaturnRingHalf(
          ctx,
          item.pos3D,
          item.camPos[2],
          ss.saturnG1,
          ss.saturnG2,
          cam,
          focal,
          cx,
          cy,
          item.spec.visualSize * 1.32,
          item.spec.visualSize * 2.32,
          true
        );
      }

      drawPlanetDisc(
        ctx,
        px,
        py,
        rp,
        item.spec.litColor,
        item.spec.darkColor,
        ux,
        uy,
        phaseCos,
        item.spec.name
      );

      if (item.spec.hasRing) {
        drawSaturnRingHalf(
          ctx,
          item.pos3D,
          item.camPos[2],
          ss.saturnG1,
          ss.saturnG2,
          cam,
          focal,
          cx,
          cy,
          item.spec.visualSize * 1.32,
          item.spec.visualSize * 2.32,
          false
        );
      }

      if (options.selectedBodyId === item.spec.name) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, rp + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ss.screenHits.push({
        id: item.spec.name,
        name: item.spec.name,
        subtitle: item.spec.subtitle,
        screenX: px,
        screenY: py,
        screenRadius: Math.max(12, rp + 8),
        semiMajorAu: item.spec.orbital.semiMajorAu,
        periodYears: item.spec.orbital.periodYears,
        eccentricity: item.spec.orbital.eccentricity,
        inclinationDeg: item.spec.orbital.inclinationDeg,
        velocityKms: item.spec.orbitalVelocityKms,
      });

      if (options.showLabels) {
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle =
          options.selectedBodyId === item.spec.name
            ? 'rgba(253, 230, 138, 0.96)'
            : 'rgba(176, 190, 218, 0.85)';
        ctx.textAlign = 'center';
        ctx.fillText(item.spec.name, px, py + rp + 13);
      }
    } else if (item.kind === 'moon') {
      const mx = cx + (focal * item.camPos[0]) / item.camPos[2];
      const my = cy - (focal * item.camPos[1]) / item.camPos[2];
      if (mx < -60 || mx > width + 60 || my < -60 || my > height + 60) continue;

      const rm = Math.max(1.5, (0.0052 * focal) / item.camPos[2]);
      const toSun3D = normalize3(sub3(ss.center, item.pos3D));
      const toCam3D = normalize3(sub3([0, 0, 0], item.pos3D));
      const phaseCos = dot3(toSun3D, toCam3D);
      const illum = Math.max(0.08, Math.min(0.98, 0.5 * (1 + phaseCos)));

      const dx = sunScreenX - mx;
      const dy = sunScreenY - my;
      const n = Math.hypot(dx, dy) || 1;

      drawRealMoon(ctx, mx, my, rm, {
        sunDirX: dx / n,
        sunDirY: dy / n,
        illumination: illum,
        haloAlpha: 0.25,
      });

      ss.screenHits.push({
        id: 'Moon',
        name: 'Moon',
        subtitle: "Earth's natural satellite",
        screenX: mx,
        screenY: my,
        screenRadius: Math.max(10, rm + 6),
        semiMajorAu: 0.00257,
        periodYears: 0.0748,
        eccentricity: 0.0549,
        inclinationDeg: 5.145,
        velocityKms: 1.02,
      });

      if (options.showLabels && rm >= 2.2) {
        ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = 'rgba(205, 214, 234, 0.82)';
        ctx.textAlign = 'center';
        ctx.fillText('Moon', mx, my + rm + 11);
      }
    }
  }
}

export function hitTestSolarBody(
  ss: SolarSystem,
  screenX: number,
  screenY: number
): ScreenBodyHit | null {
  let best: ScreenBodyHit | null = null;
  let bestDist = Infinity;
  for (const hit of ss.screenHits) {
    const d = Math.hypot(screenX - hit.screenX, screenY - hit.screenY);
    if (d <= hit.screenRadius && d < bestDist) {
      best = hit;
      bestDist = d;
    }
  }
  return best;
}
