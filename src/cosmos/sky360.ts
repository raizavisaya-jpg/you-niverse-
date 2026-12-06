import {
  CameraBasis,
  dot3,
  normalize3,
  projectPoint,
  RGB,
  SeededRNG,
  starColor,
  Vec3,
  warmColor,
} from './math';
import {
  BASE_H,
  BASE_W,
  GalaxyScene,
  PinnedStar,
  collectCompletedScene,
} from './galaxyScene';
import { drawRealMoon, drawRealStar, drawSoftBloom } from './starRenderer';
import { SUN_FORWARD } from './solarSystem';

export const PIN_FOCAL = 520.0;

export interface SkyPoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  color: RGB;
  spikes: boolean;
  twinkle: boolean;
  twinklePhase: number;
  twinkleSpeed: number;
  isBloom?: boolean;
  focalScale?: number;
}

export interface Sky360 {
  points: SkyPoint[];
  moonDir: Vec3;
  moonYawPitch: [number, number];
  moonBaseAngularRadius: number;
}

function unitVector(rng: SeededRNG): Vec3 {
  while (true) {
    const x = rng.gauss(0, 1);
    const y = rng.gauss(0, 1);
    const z = rng.gauss(0, 1);
    const d = Math.hypot(x, y, z);
    if (d > 0.01) return [x / d, y / d, z / d];
  }
}

export function buildSky360(
  galaxyScene: GalaxyScene,
  viewportW: number,
  viewportH: number
): Sky360 {
  const rng = new SeededRNG(9973);
  const points: SkyPoint[] = [];

  const addPoint = (
    x: number,
    y: number,
    z: number,
    radius: number,
    color: RGB,
    opts: { spikes?: boolean; twinkle?: boolean; isBloom?: boolean; focalScale?: number } = {}
  ) => {
    points.push({
      x,
      y,
      z,
      radius,
      color,
      spikes: opts.spikes ?? false,
      twinkle: opts.twinkle ?? false,
      twinklePhase: rng.uniform(0, Math.PI * 2),
      twinkleSpeed: rng.uniform(1.4, 3.2),
      isBloom: opts.isBloom,
      focalScale: opts.focalScale,
    });
  };

  // 1. All-sky real glowing stars
  for (let i = 0; i < 850; i++) {
    const [x, y, z] = unitVector(rng);
    const sz = rng.choice([0.65, 0.75, 0.9, 1.15, 1.45, 2.1]);
    const col = starColor(rng, 'field', rng.uniform(0.5, 1.0));
    addPoint(x, y, z, sz, col, {
      spikes: sz >= 1.95 && rng.random() < 0.6,
      twinkle: true,
    });
  }

  // 2. Milky Way galactic band (tilted ring of stars + soft dust clouds)
  const ct = Math.cos(0.6);
  const st = Math.sin(0.6);
  for (let i = 0; i < 520; i++) {
    const dense = rng.random() < 0.5;
    const a = dense ? rng.gauss(2.2, 0.7) : rng.uniform(0, Math.PI * 2);
    const spread = dense ? 0.13 : 0.07;
    const x = Math.cos(a);
    let y = rng.gauss(0, spread);
    let z = Math.sin(a);
    const yRot = y * ct - z * st;
    const zRot = y * st + z * ct;
    y = yRot;
    z = zRot;
    const kind = rng.random() < 0.4 ? 'old' : 'field';
    const sz = rng.choice([0.6, 0.75, 1.0, 1.3, 1.65]);
    addPoint(x, y, z, sz, starColor(rng, kind, rng.uniform(0.45, 0.92)), {
      twinkle: true,
    });

    if (i % 18 === 0) {
      addPoint(x * 1.1, y * 1.1, z * 1.1, rng.uniform(18, 34), warmColor(0.06), {
        isBloom: true,
      });
    }
  }

  // 3. Distant 3D spiral galaxies (not overlapping front or solar system)
  let made = 0;
  while (made < 5) {
    const dir = unitVector(rng);
    if (dir[2] > 0.45) continue;
    if (dot3(dir, SUN_FORWARD) > 0.78) continue;

    const scale = rng.uniform(0.6, 0.92);
    const tilt1 = rng.uniform(0.4, 1.3);
    const tilt2 = rng.uniform(0, Math.PI);
    const cxg = dir[0] * 3;
    const cyg = dir[1] * 3;
    const czg = dir[2] * 3;
    const c1 = Math.cos(tilt1);
    const s1 = Math.sin(tilt1);
    const c2 = Math.cos(tilt2);
    const s2 = Math.sin(tilt2);

    const put = (
      x: number,
      y: number,
      z: number,
      radius: number,
      col: RGB,
      isBloom = false,
      spikes = false
    ) => {
      const y1 = y * c1 - z * s1;
      const z1 = y * s1 + z * c1;
      const x2 = x * c2 - y1 * s2;
      const y2 = x * s2 + y1 * c2;
      addPoint(cxg + x2 * scale, cyg + y2 * scale, czg + z1 * scale, radius, col, {
        isBloom,
        spikes,
      });
    };

    put(0, 0, 0, 20, warmColor(0.26), true);
    for (let j = 0; j < 140; j++) {
      const d = rng.random();
      const r = 0.06 + d * 0.9;
      const a = rng.randInt(0, 1) * Math.PI + 2.9 * Math.log(1 + r * 8);
      const s = 0.02 + r * 0.07;
      const kind = d < 0.2 ? 'old' : rng.choice(['young', 'young', 'field', 'hii'] as const);
      put(
        r * Math.cos(a) + rng.gauss(0, s),
        r * Math.sin(a) + rng.gauss(0, s),
        rng.gauss(0, 0.02),
        rng.choice([0.9, 1.1, 1.4]),
        starColor(rng, kind, rng.uniform(0.6, 1.0))
      );
    }
    for (let j = 0; j < 50; j++) {
      put(
        rng.gauss(0, 0.07),
        rng.gauss(0, 0.07),
        rng.gauss(0, 0.03),
        rng.choice([1.2, 1.6]),
        starColor(rng, 'old', rng.uniform(0.7, 1.0))
      );
    }
    put(0, 0, 0, 7, [1.0, 0.95, 0.78], true);
    made++;
  }

  // 4. Pin the completed intro scene (galaxy + poem + blue cluster + far galaxies)
  const introScale = Math.min(viewportW / BASE_W, viewportH / BASE_H);
  const pinned: PinnedStar[] = collectCompletedScene(galaxyScene);
  for (const pt of pinned) {
    const x = (pt.cx * introScale) / PIN_FOCAL;
    const y = (pt.cy * introScale) / PIN_FOCAL;
    const d = Math.hypot(x, y, 1);
    addPoint(x / d, y / d, 1 / d, pt.radius * introScale, pt.color, {
      spikes: pt.spikes,
      twinkle: pt.twinkle,
      isBloom: pt.isBloom,
      focalScale: 1,
    });
  }

  // 5. Pin the featured glowing Sky Moon at its exact intro screen direction
  const mx = (galaxyScene.moonPos.x * introScale) / PIN_FOCAL;
  const my = (galaxyScene.moonPos.y * introScale) / PIN_FOCAL;
  const moonDir = normalize3([mx, my, 1]);
  const moonYaw = Math.atan2(moonDir[0], moonDir[2]);
  const moonPitch = Math.asin(Math.max(-1, Math.min(1, moonDir[1])));
  const moonBaseAngularRadius = (galaxyScene.moonPos.radius * introScale) / PIN_FOCAL;

  return {
    points,
    moonDir,
    moonYawPitch: [moonYaw, moonPitch],
    moonBaseAngularRadius,
  };
}

export function renderSky360(
  ctx: CanvasRenderingContext2D,
  sky: Sky360,
  cam: CameraBasis,
  focal: number,
  width: number,
  height: number,
  timeSec: number
): void {
  const cx = width / 2;
  const cy = height / 2;
  const zoomRatio = focal / PIN_FOCAL;

  // Deep void backdrop
  const bg = ctx.createRadialGradient(
    cx,
    cy,
    20,
    cx,
    cy,
    Math.max(width, height) * 0.85
  );
  bg.addColorStop(0, '#070717');
  bg.addColorStop(0.6, '#04040e');
  bg.addColorStop(1, '#020208');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Render stars, galactic blooms, and pinned poem/galaxy
  for (const s of sky.points) {
    const p = projectPoint([s.x, s.y, s.z], cam);
    if (p[2] < 0.2) continue;

    const px = cx + (focal * p[0]) / p[2];
    const py = cy - (focal * p[1]) / p[2];
    if (px < -80 || px > width + 80 || py < -80 || py > height + 80) continue;

    const r = s.radius * (s.focalScale ? zoomRatio * 0.45 + 0.55 : 0.85 + 0.15 * zoomRatio);

    if (s.isBloom) {
      drawSoftBloom(ctx, px, py, Math.max(2, r), s.color, 0.48);
    } else {
      const tw = s.twinkle
        ? 0.68 + 0.32 * Math.sin(timeSec * s.twinkleSpeed + s.twinklePhase)
        : 1;
      drawRealStar(ctx, px, py, r, s.color, {
        spikes: s.spikes,
        alpha: tw,
        glowScale: s.spikes ? 4.8 : 3.2,
      });
    }
  }

  // Render featured luminous Sky Moon
  const mp = projectPoint(sky.moonDir, cam);
  if (mp[2] > 0.2) {
    const mpx = cx + (focal * mp[0]) / mp[2];
    const mpy = cy - (focal * mp[1]) / mp[2];
    if (mpx > -120 && mpx < width + 120 && mpy > -120 && mpy < height + 120) {
      const mr = (sky.moonBaseAngularRadius * focal) / mp[2];
      drawRealMoon(ctx, mpx, mpy, Math.max(4, mr), {
        sunDirX: 0.78,
        sunDirY: 0.52,
        illumination: 0.72,
        haloAlpha: 0.38,
      });
    }
  }
}
