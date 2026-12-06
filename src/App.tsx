import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  createGalaxyScene,
  GALAXY_TIME,
  GalaxyScene,
  PAUSE_TIME,
  renderGalaxyIntro,
  TEXT_START,
  TEXT_TIME,
  ZOOM_END,
  ZOOM_START,
  ZOOM_TIME,
} from './cosmos/galaxyScene';
import { makeCameraBasis } from './cosmos/math';
import { buildSky360, PIN_FOCAL, renderSky360, Sky360 } from './cosmos/sky360';
import {
  createSolarSystem,
  EARTH_YEAR_SEC,
  hitTestSolarBody,
  renderSolarSystem,
  ScreenBodyHit,
  SolarSystem,
  SUN_AT,
} from './cosmos/solarSystem';

type Phase = 'intro' | 'ready' | 'explore';
type FocusTarget = 'galaxy' | 'moon' | 'solar' | 'free';

const DRIFT_SPEED = 0.0014;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<Phase>('intro');
  const [focusTarget, setFocusTarget] = useState<FocusTarget>('galaxy');
  const [showLabels, setShowLabels] = useState(true);
  const [showOrbitPaths, setShowOrbitPaths] = useState(false); // OFF by default: no visible grid lines
  const [timeSpeed, setTimeSpeed] = useState<number>(1);
  const [paused, setPaused] = useState(false);
  const [selectedBody, setSelectedBody] = useState<ScreenBodyHit | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [welcomeOpen, setWelcomeOpen] = useState(true);

  // Mutable animation & camera refs for 60fps loop without React re-renders
  const phaseRef = useRef<Phase>('intro');
  const showLabelsRef = useRef(showLabels);
  const showOrbitPathsRef = useRef(showOrbitPaths);
  const timeSpeedRef = useRef(timeSpeed);
  const pausedRef = useRef(paused);
  const selectedBodyIdRef = useRef<string | null>(null);

  const galaxySceneRef = useRef<GalaxyScene | null>(null);
  const sky360Ref = useRef<Sky360 | null>(null);
  const solarSystemRef = useRef<SolarSystem | null>(null);

  const introStartRef = useRef<number>(performance.now());
  const simYearsRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(performance.now());

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const focalRef = useRef(PIN_FOCAL);
  const gotoRef = useRef<[number, number] | null>(null);
  const gotoFocalRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const movedDuringDragRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    showOrbitPathsRef.current = showOrbitPaths;
  }, [showOrbitPaths]);

  useEffect(() => {
    timeSpeedRef.current = timeSpeed;
  }, [timeSpeed]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    selectedBodyIdRef.current = selectedBody?.id ?? null;
  }, [selectedBody]);

  const enterExplore = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !galaxySceneRef.current) return;
    if (phaseRef.current === 'explore') return;

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;

    sky360Ref.current = buildSky360(galaxySceneRef.current, w, h);
    if (!solarSystemRef.current) {
      solarSystemRef.current = createSolarSystem();
    }

    yawRef.current = 0;
    pitchRef.current = 0;
    focalRef.current = PIN_FOCAL;
    gotoRef.current = null;
    gotoFocalRef.current = null;
    setZoomPercent(100);
    setFocusTarget('galaxy');
    phaseRef.current = 'explore';
    setPhase('explore');
  }, []);

  const handleWelcomeEnter = useCallback(() => {
  // Restart the intro from the beginning after the visitor enters.
  galaxySceneRef.current = createGalaxyScene();
  introStartRef.current = performance.now();
  lastFrameRef.current = performance.now();
  phaseRef.current = 'intro';
  setPhase('intro');
  setWelcomeOpen(false);

  if (audioRef.current) {
    audioRef.current.currentTime = 11;
    audioRef.current.play().catch(console.error);
  }
}, []);

const togglePlayback = useCallback(() => {
  if (paused) {
    setPaused(false);
    if (!welcomeOpen) {
      audioRef.current?.play().catch(console.error);
    }
  } else {
    setPaused(true);
    audioRef.current?.pause();
  }
}, [paused, welcomeOpen]);

const replayIntro = useCallback(() => {
  galaxySceneRef.current = createGalaxyScene();
  introStartRef.current = performance.now();
  yawRef.current = 0;
  pitchRef.current = 0;
  focalRef.current = PIN_FOCAL;
  gotoRef.current = null;
  gotoFocalRef.current = null;
  setSelectedBody(null);
  setFocusTarget('galaxy');
  phaseRef.current = 'intro';
  setPhase('intro');
}, []);

  const flyTo = useCallback(
    (target: 'galaxy' | 'moon' | 'solar') => {
      if (phaseRef.current !== 'explore') {
        enterExplore();
      }
      setFocusTarget(target);
      if (target === 'galaxy') {
        gotoRef.current = [0, 0];
        gotoFocalRef.current = PIN_FOCAL;
        setSelectedBody(null);
      } else if (target === 'moon') {
        const mYP = sky360Ref.current?.moonYawPitch ?? [-0.58, 0.34];
        gotoRef.current = [mYP[0], mYP[1]];
        gotoFocalRef.current = 920;
        setSelectedBody(null);
      } else if (target === 'solar') {
        gotoRef.current = [SUN_AT[0], SUN_AT[1]];
        gotoFocalRef.current = 640;
      }
    },
    [enterExplore]
  );

  const adjustZoom = useCallback((factor: number) => {
    if (phaseRef.current !== 'explore') return;
    gotoFocalRef.current = null;
    const next = Math.max(260, Math.min(1800, focalRef.current * factor));
    focalRef.current = next;
    setZoomPercent(Math.round((next / PIN_FOCAL) * 100));
  }, []);

  // Initialize scenes & animation loop
  useEffect(() => {
    galaxySceneRef.current = createGalaxyScene();
    solarSystemRef.current = createSolarSystem();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      // Jump straight to finished vista if reduced motion is preferred
      introStartRef.current = performance.now() - 25000;
    }

    let rafId = 0;
    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(renderLoop);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(renderLoop);
        return;
      }

      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const timeSec = now / 1000;

      ctx.save();
      ctx.scale(dpr, dpr);

      if (phaseRef.current === 'intro' || phaseRef.current === 'ready') {
        const scene = galaxySceneRef.current!;
        const elapsed = Math.max(0, (now - introStartRef.current) / 1000);

        const initialPause = 0.8;
        const tForm = Math.max(0, elapsed - initialPause);
        const gp = Math.min(1, tForm / GALAXY_TIME);
        const tp = Math.max(
          0,
          Math.min(1, (tForm - GALAXY_TIME * TEXT_START) / TEXT_TIME)
        );
        const formEnd = Math.max(
          GALAXY_TIME,
          GALAXY_TIME * TEXT_START + TEXT_TIME
        );

        const tZoom = Math.max(0, tForm - formEnd - PAUSE_TIME);
        const rawU = Math.min(1, tZoom / ZOOM_TIME);
        const u = rawU * rawU * (3 - 2 * rawU);
        const zoom = ZOOM_START + (ZOOM_END - ZOOM_START) * u;

        renderGalaxyIntro(ctx, scene, width, height, {
          gp,
          tp,
          zoom,
          deepU: u,
          timeSec,
        });

        if (rawU >= 1 && phaseRef.current === 'intro') {
          phaseRef.current = 'ready';
          setPhase('ready');
        }
      } else {
        // Explore 360° mode
        if (!pausedRef.current) {
          simYearsRef.current += (dtSec * timeSpeedRef.current) / EARTH_YEAR_SEC;
        }

        if (gotoRef.current && !draggingRef.current) {
          const [ty, tp] = gotoRef.current;
          const dy = ((ty - yawRef.current + Math.PI) % (2 * Math.PI)) - Math.PI;
          const dyWrapped = dy < -Math.PI ? dy + 2 * Math.PI : dy;
          const dp = tp - pitchRef.current;
          yawRef.current += dyWrapped * 0.085;
          pitchRef.current += dp * 0.085;

          if (gotoFocalRef.current !== null) {
            focalRef.current += (gotoFocalRef.current - focalRef.current) * 0.085;
            setZoomPercent(Math.round((focalRef.current / PIN_FOCAL) * 100));
          }

          if (Math.abs(dyWrapped) < 0.0025 && Math.abs(dp) < 0.0025) {
            gotoRef.current = null;
            gotoFocalRef.current = null;
          }
        } else if (!draggingRef.current && !pausedRef.current) {
          // Gentle ambient drift only when not locked on the solar system
          if (Math.abs(yawRef.current - SUN_AT[0]) > 0.35) {
            yawRef.current += DRIFT_SPEED * 0.65;
          }
        }

        const cam = makeCameraBasis(yawRef.current, pitchRef.current);
        if (sky360Ref.current) {
          renderSky360(
            ctx,
            sky360Ref.current,
            cam,
            focalRef.current,
            width,
            height,
            timeSec
          );
        }
        if (solarSystemRef.current) {
          renderSolarSystem(
            ctx,
            solarSystemRef.current,
            cam,
            focalRef.current,
            width,
            height,
            simYearsRef.current,
            {
              showLabels: showLabelsRef.current,
              showOrbitGuides: showOrbitPathsRef.current,
              selectedBodyId: selectedBodyIdRef.current,
            }
          );

          // Keep selected planet telemetry coordinates updated if selected
          if (selectedBodyIdRef.current) {
            const updated = solarSystemRef.current.screenHits.find(
              (h) => h.id === selectedBodyIdRef.current
            );
            if (updated) {
              // No React state thrash needed; inspector shows static orbital parameters
            }
          }
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 's') {
        flyTo('solar');
      } else if (key === 'g') {
        flyTo('galaxy');
      } else if (key === 'm') {
        flyTo('moon');
      } else if (key === ' ') {
        e.preventDefault();
        if (phaseRef.current !== 'explore') {
          enterExplore();
        } else {
          setPaused((prev) => !prev);
        }
      } else if (key === 'escape') {
        setSelectedBody(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enterExplore, flyTo]);

  // Pointer & Wheel Handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    draggingRef.current = true;
    movedDuringDragRef.current = false;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    if (phaseRef.current === 'explore') {
      gotoRef.current = null;
      gotoFocalRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    if (
      Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y
      ) > 5
    ) {
      movedDuringDragRef.current = true;
    }

    if (phaseRef.current === 'explore') {
      const sensitivity = 0.0042 * (PIN_FOCAL / focalRef.current);
      yawRef.current -= dx * sensitivity;
      pitchRef.current = Math.max(
        -1.45,
        Math.min(1.45, pitchRef.current + dy * sensitivity)
      );
      setFocusTarget('free');
    }

    lastPointerRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = false;
    if (!movedDuringDragRef.current) {
      if (phaseRef.current !== 'explore') {
        enterExplore();
      } else if (solarSystemRef.current && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const hit = hitTestSolarBody(
          solarSystemRef.current,
          e.clientX - rect.left,
          e.clientY - rect.top
        );
        setSelectedBody(hit);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'explore') return;
    const factor = e.deltaY < 0 ? 1.09 : 0.917;
    adjustZoom(factor);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#03030b] select-none">
      {/* Background music: starts at 0:11 after ENTER and repeats from 0:11 */}
      <audio
        ref={audioRef}
        src="/assets/aistudio/music/background.mp3"
        preload="auto"
        onEnded={() => {
          if (audioRef.current) {
            audioRef.current.currentTime = 11;
            audioRef.current.play().catch(console.error);
          }
        }}
      />

      {/* Main Full-Viewport Interactive Cosmos Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className={`block w-full h-full touch-none transition-[filter,transform] duration-1000 ease-in-out ${
          welcomeOpen ? 'blur-md scale-105' : 'blur-0 scale-100'
        } ${
          phase === 'explore' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
        aria-label="Interactive 360-degree cosmos, glowing stars, Moon, and Keplerian solar system"
      />

      {/* Welcome overlay: the cosmos stays blurred until the visitor enters */}
      {welcomeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6 bg-[#03030b]/45 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#090b19]/85 p-8 text-center shadow-2xl shadow-black/40 sm:p-12">
            <Sparkles className="mx-auto mb-6 h-7 w-7 text-amber-200" />
            <p className="mb-5 text-xs uppercase tracking-[0.4em] text-slate-400">
              you(niverse)
            </p>
            <h1 className="font-serif-display text-3xl leading-relaxed text-white sm:text-4xl">
              u've found ur way into
              <span className="block italic text-amber-100">my mind</span>
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-slate-400">
              one thought of u, one more star would appear
            </p>
            <button
              type="button"
              onClick={handleWelcomeEnter}
              className="mt-9 rounded-full border border-amber-100/30 bg-white/10 px-8 py-3 text-sm tracking-widest text-amber-50 transition-all duration-500 hover:scale-105 hover:bg-white/20"
            >
              ENTER THE UNIVERSE <span aria-hidden="true">✦</span>
            </button>
            <p className="mt-5 text-[10px] uppercase tracking-widest text-slate-500">
              stay awhile
            </p>
          </div>
        </div>
      )}


            {/* Minimal Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-8 px-6 py-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <span className="font-serif-display text-xl font-semibold tracking-wide text-slate-100 whitespace-nowrap shrink-0">
            you(niverse)
          </span>
        </div>

        <div className="hidden sm:block" />

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {phase !== 'explore' ? (
            <button
              type="button"
              onClick={enterExplore}
              className="px-4 py-2 text-xs font-medium text-slate-100 bg-white/10 hover:bg-white/16 border border-white/15 rounded-lg backdrop-blur-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore 360° Cosmos
            </button>
          ) : (
            <button
              type="button"
              onClick={replayIntro}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/8 hover:bg-white/15 border border-white/12 rounded-lg backdrop-blur-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Replay Intro</span>
            </button>
          )}
        </div>
      </header>

      {/* Subtle Intro / Ready Prompt */}
      {phase === 'ready' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-8 z-20 flex justify-center px-4">
          <button
            type="button"
            onClick={enterExplore}
            className="pointer-events-auto px-5 py-2.5 text-xs font-medium tracking-wide text-amber-100/95 bg-[#0a0d1c]/75 hover:bg-[#121730]/85 border border-amber-200/20 rounded-lg backdrop-blur-md transition-colors cursor-pointer"
          >
            Click anywhere to enter the 360° cosmos
          </button>
        </div>
      )}

      {/* Celestial Body Orbital Telemetry Card (when a planet, Sun, or Moon is clicked) */}
      {phase === 'explore' && selectedBody && (
        <aside
          className="fixed top-18 right-6 z-20 w-72 bg-[#070914]/85 backdrop-blur-md border border-white/12 rounded-xl p-4 text-slate-100"
          aria-label={`${selectedBody.name} orbital telemetry`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-amber-100 leading-tight">
                {selectedBody.name}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{selectedBody.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedBody(null)}
              className="p-1 text-slate-400 hover:text-white rounded-md transition-colors cursor-pointer"
              aria-label="Close celestial details"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedBody.id !== 'Sun' ? (
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-3 text-xs">
              <div>
                <dt className="text-slate-400">Semi-Major Axis</dt>
                <dd className="font-mono-tabular text-sm font-medium text-slate-100 mt-0.5">
                  {selectedBody.semiMajorAu < 0.01
                    ? '0.00257 AU'
                    : `${selectedBody.semiMajorAu.toFixed(3)} AU`}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Orbital Period</dt>
                <dd className="font-mono-tabular text-sm font-medium text-slate-100 mt-0.5">
                  {selectedBody.periodYears < 0.2
                    ? `${(selectedBody.periodYears * 365.25).toFixed(1)} d`
                    : `${selectedBody.periodYears.toFixed(2)} yr`}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Eccentricity</dt>
                <dd className="font-mono-tabular text-sm font-medium text-slate-100 mt-0.5">
                  {selectedBody.eccentricity.toFixed(4)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Inclination</dt>
                <dd className="font-mono-tabular text-sm font-medium text-slate-100 mt-0.5">
                  {selectedBody.inclinationDeg.toFixed(2)}°
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Mean Orbital Speed</dt>
                <dd className="font-mono-tabular text-sm font-medium text-amber-200 mt-0.5">
                  {selectedBody.velocityKms.toFixed(2)} km/s
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-300">
              Central gravitational anchor of the Solar System. All 8 planets, Earth&apos;s Moon, and 320 main-belt asteroids follow Keplerian elliptical trajectories around its barycenter.
            </p>
          )}
        </aside>
      )}

      {/* Compact Bottom Observatory Control Dock (Explore Mode) */}
      {phase === 'explore' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center gap-2 px-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 bg-[#070914]/80 backdrop-blur-md border border-white/12 rounded-xl px-3 py-2">
            {/* Viewpoint Selectors */}
            <div className="flex items-center gap-1 pr-2 border-r border-white/10">
              <button
                type="button"
                onClick={() => flyTo('galaxy')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusTarget === 'galaxy'
                    ? 'bg-amber-300/18 text-amber-200'
                    : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
                title="Fly to Galaxy & Poem (G)"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Galaxy</span>
              </button>
              <button
                type="button"
                onClick={() => flyTo('moon')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusTarget === 'moon'
                    ? 'bg-amber-300/18 text-amber-200'
                    : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
                title="Fly to Moon (M)"
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Moon</span>
              </button>
              <button
                type="button"
                onClick={() => flyTo('solar')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusTarget === 'solar'
                    ? 'bg-amber-300/18 text-amber-200'
                    : 'text-slate-300 hover:text-white hover:bg-white/8'
                }`}
                title="Fly to Solar System (S)"
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Solar System</span>
              </button>
            </div>

            {/* Orbital Time & Playback */}
            <div className="flex items-center gap-1 pr-2 border-r border-white/10">
              <button
                type="button"
                onClick={togglePlayback}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/8 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={paused ? 'Resume motion (Space)' : 'Pause motion (Space)'}
              >
                {paused ? (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{paused ? 'Play' : 'Pause'}</span>
              </button>

              {[1, 5, 25].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setTimeSpeed(spd)}
                  className={`px-2 py-1 text-xs font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    timeSpeed === spd
                      ? 'bg-white/16 text-amber-200'
                      : 'text-slate-400 hover:text-white hover:bg-white/8'
                  }`}
                  title={`Orbital time speed ${spd}×`}
                >
                  {spd}×
                </button>
              ))}
            </div>

            {/* Labels, Optional Orbit Paths, and Zoom */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showLabels
                    ? 'bg-white/12 text-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-white/8'
                }`}
                title="Toggle planet labels"
              >
                {showLabels ? (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Labels</span>
              </button>

              <button
                type="button"
                onClick={() => setShowOrbitPaths((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showOrbitPaths
                    ? 'bg-white/12 text-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-white/8'
                }`}
                title="Toggle subtle Keplerian orbit paths"
              >
                <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Orbits</span>
              </button>

              <button
                type="button"
                onClick={() => adjustZoom(0.85)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/8 rounded-lg transition-colors cursor-pointer"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono-tabular text-slate-400 w-10 text-center">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(1.18)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/8 rounded-lg transition-colors cursor-pointer"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400/80 flex items-center gap-2">
            <Compass className="w-3 h-3 text-slate-400/70" aria-hidden="true" />
            <span>Drag to look around</span>
            <span aria-hidden="true">·</span>
            <span>Scroll to zoom</span>
            <span aria-hidden="true">·</span>
            <span>Click any planet for orbital data</span>
            <span aria-hidden="true">·</span>
          </p>
        </div>
      )}
    </div>
  );
}
