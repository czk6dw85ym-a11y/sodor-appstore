import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  Wind,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SodorGameEngine } from './game/engine';
import type { GameMode, HudSnapshot } from './game/types';
import { TitleLockup } from './components/TitleLockup';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'express',
  cameraMode: 'chase',
  muted: false,
  speedMph: 25,
  maxSpeedMph: 55,
  throttle: 0.45,
  steam: 75,
  boosting: false,
  whistleCooldown: 0,
  lane: 1,
  score: 0,
  bestScore: 0,
  starsCollected: 0,
  totalStars: 37,
  combo: 0,
  stopsCompleted: 0,
  totalStops: 5,
  nextStationName: 'KNAPFORD',
  nextStationDistance: 140,
  nextStationLane: 1,
  inStopZone: false,
  stopHoldProgress: 0,
  timeRemaining: 150,
  elapsedTime: 0,
  rank: 'Bronze',
  toastMessage: '',
  toastTone: 'blue',
  toastId: 0,
  hazardAhead: false,
  hazardLane: 1,
  hazardDistance: 999,
  whistlePrompt: false,
  lapsCompleted: 0,
};

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SodorGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SodorGameEngine(
      el,
      (snapshot) => {
        setHud(snapshot);
      },
      () => {
        setContextLost(true);
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = (mode: GameMode) => {
    engineRef.current?.startGame(mode);
  };

  const handleCameraLabel =
    hud.cameraMode === 'chase'
      ? 'Chase'
      : hud.cameraMode === 'hero'
        ? 'Face'
        : 'Aerial';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#6ab0f5]">
      {/* Isolated WebGL mount container — React HUD overlays never re-create the canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Graceful WebGL fallback if context is lost */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#102a4c] p-6 text-center text-[#fff8e1]">
          <div className="railway-cream-panel max-w-md rounded-2xl p-8 text-[#132f54]">
            <h2 className="font-display text-2xl font-bold">Graphics Reset Needed</h2>
            <p className="mt-2 text-sm font-semibold text-[#31547c]">
              The 3D view was interrupted by the browser. Reload the page to climb back aboard.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="railway-btn-primary font-display mt-5 rounded-xl px-6 py-2.5 text-base font-bold cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY (over live sweeping Sodor 3D world) */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-6 sm:py-9">
          {/* Upper calm sky zone: bespoke crest lockup */}
          <div className="flex flex-col items-center gap-3 pt-1">
            <TitleLockup />
          </div>

          {/* Lower action zone: leaves center viewport wide open on Thomas! */}
          <div className="pointer-events-auto flex flex-col items-center gap-3 pb-2">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleStart('express')}
                className="railway-btn-primary font-display flex items-center gap-2.5 rounded-2xl px-8 py-3.5 text-xl font-bold cursor-pointer whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-current" />
                Play Express
              </button>
              <button
                type="button"
                onClick={() => handleStart('freeroam')}
                className="railway-btn-secondary font-display flex items-center gap-2 rounded-2xl px-6 py-3.5 text-lg font-bold cursor-pointer whitespace-nowrap"
              >
                Free Roam
              </button>
            </div>

            {/* Single flat control-hint line */}
            <div className="railway-panel rounded-xl px-4 py-1.5 text-xs font-bold tracking-wide text-[#fef5d6] sm:text-[13px]">
              W/S Throttle · A/D Switch · Space Whistle · Shift Boost · Drag Rotate · Scroll Zoom · C Camera · Esc Pause
            </div>

            {hud.bestScore > 0 && (
              <div className="font-display text-sm font-semibold text-[#fff9e6] drop-shadow-[0_2px_6px_rgba(8,24,48,0.8)] tabular-nums">
                Best Score: {hud.bestScore.toLocaleString()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (low-occlusion perimeter clusters, zero backdrop-filter) */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          {/* Top Row: Route / Score (left) & Timer / Controls (right) */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left Cluster */}
            <div className="railway-panel flex flex-col gap-0.5 rounded-xl px-3.5 py-2 text-[#fff8e2] sm:px-4">
              <div className="flex items-center gap-2.5 text-xs font-bold tracking-wide text-[#f7d97e]">
                {hud.mode === 'express' ? (
                  <span className="tabular-nums">
                    STOPS {hud.stopsCompleted}/{hud.totalStops}
                  </span>
                ) : (
                  <span className="tabular-nums">
                    FREE ROAM · LAP {hud.lapsCompleted + 1}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-display text-sm font-bold text-white tabular-nums">
                  {hud.score.toLocaleString()} PTS
                </span>
              </div>
              {hud.mode === 'express' && (
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#e6f1ff]">
                  <span>Next: {hud.nextStationName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-[#9ae6b4]">{hud.nextStationDistance}m</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#ffd873]">
                    {hud.nextStationLane === -1 ? 'Inner' : 'Outer'}
                  </span>
                </div>
              )}
            </div>

            {/* Center Event Toast / Station Stop Prompt (brief, clear, non-blocking) */}
            <div className="hidden flex-col items-center gap-1.5 md:flex">
              {hud.inStopZone && (
                <div className="railway-panel flex flex-col items-center rounded-xl px-5 py-2 text-[#fff8e2]">
                  <span className="font-display text-sm font-bold text-[#7ef2a6]">
                    {hud.speedMph <= 4
                      ? `Boarding at ${hud.nextStationName}...`
                      : `Slow down & stop at ${hud.nextStationName}`}
                  </span>
                  <div className="mt-1 h-2 w-40 overflow-hidden rounded-full bg-[#0a1d35]">
                    <div
                      className="h-full bg-[#4ade80] transition-transform duration-100 origin-left"
                      style={{ transform: `scaleX(${hud.stopHoldProgress})` }}
                    />
                  </div>
                </div>
              )}

              {!hud.inStopZone && hud.hazardAhead && (
                <div className="railway-panel flex items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-extrabold text-[#ffe066]">
                  <span>
                    {hud.whistlePrompt
                      ? `Animal on ${hud.hazardLane === -1 ? 'Inner' : 'Outer'} track (${hud.hazardDistance}m) — Press Space to Whistle`
                      : `Truck ahead on ${hud.hazardLane === -1 ? 'Inner' : 'Outer'} track (${hud.hazardDistance}m)`}
                  </span>
                </div>
              )}

              {hud.toastMessage && !hud.inStopZone && !hud.hazardAhead && (
                <div
                  key={hud.toastId}
                  className={`railway-panel rounded-xl px-4 py-1.5 font-display text-sm font-semibold ${
                    hud.toastTone === 'gold'
                      ? 'text-[#ffe066]'
                      : hud.toastTone === 'warn'
                        ? 'text-[#ffb3a8]'
                        : 'text-[#e8f4ff]'
                  }`}
                >
                  {hud.toastMessage}
                </div>
              )}
            </div>

            {/* Top-Right Cluster: Stars, Timer & Utility Buttons */}
            <div className="flex items-center gap-2">
              <div className="railway-panel flex items-center gap-3 rounded-xl px-3.5 py-2 text-[#fff8e2]">
                <div className="flex items-center gap-1 text-sm font-extrabold text-[#ffe066] tabular-nums">
                  <Star className="h-4 w-4 fill-[#ffd43b] text-[#ffd43b]" />
                  {hud.starsCollected}/{hud.totalStars}
                </div>
                {hud.mode === 'express' && (
                  <>
                    <span aria-hidden="true" className="text-[#f7e098]/50">
                      |
                    </span>
                    <div
                      className={`font-display text-sm font-bold tabular-nums ${
                        hud.timeRemaining <= 25 ? 'text-[#ff7b72]' : 'text-white'
                      }`}
                    >
                      {formatClock(hud.timeRemaining)}
                    </div>
                  </>
                )}
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCamera(-1)}
                  title="Zoom in (+)"
                  className="railway-icon-btn flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCamera(1)}
                  title="Zoom out (-)"
                  className="railway-icon-btn flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleCamera()}
                  title="Switch camera (C)"
                  className="railway-icon-btn flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span className="hidden sm:inline">{handleCameraLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  title="Toggle sound (M)"
                  className="railway-icon-btn flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer"
                >
                  {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  title="Pause (Esc)"
                  className="railway-icon-btn flex h-10 w-10 items-center justify-center rounded-xl cursor-pointer"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Row: Compact Brass & Enamel Driver Gauge */}
          <div className="flex flex-col items-center gap-2">
            {/* Mobile compact toast */}
            {hud.inStopZone && (
              <div className="railway-panel rounded-xl px-4 py-1.5 text-xs font-bold text-[#7ef2a6] md:hidden">
                {hud.speedMph <= 4
                  ? `Boarding at ${hud.nextStationName}...`
                  : `Stop at ${hud.nextStationName}`}
              </div>
            )}

            <div className="railway-panel flex items-center gap-3 rounded-2xl px-4 py-2 text-[#fff8e2] sm:gap-5">
              {/* Speedometer readout */}
              <div className="flex items-baseline gap-1 min-w-[66px]">
                <span className="font-display text-2xl font-bold leading-none text-white tabular-nums">
                  {hud.speedMph}
                </span>
                <span className="text-[11px] font-extrabold tracking-wide text-[#f7d97e]">MPH</span>
              </div>

              {/* Steam pressure bar */}
              <div className="flex flex-col gap-1 min-w-[110px] sm:min-w-[150px]">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-[#d9ecff]">
                  <span className="flex items-center gap-1">
                    <Flame className={`h-3.5 w-3.5 ${hud.boosting ? 'text-[#ffbe3b]' : 'text-[#89c4ff]'}`} />
                    Steam
                  </span>
                  <span className="tabular-nums">{hud.steam}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#091c34] border border-[#f7e098]/30">
                  <div
                    className={`h-full origin-left transition-transform duration-100 ${
                      hud.boosting ? 'bg-[#ffbe3b]' : 'bg-[#45a8f5]'
                    }`}
                    style={{ transform: `scaleX(${hud.steam / 100})` }}
                  />
                </div>
              </div>

              {/* Track switch indicator buttons (clickable too!) */}
              <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-[#0a213d] p-0.5 border border-[#f7e098]/30">
                <button
                  type="button"
                  onClick={() => engineRef.current?.switchLane(-1)}
                  className={`flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                    hud.lane === -1
                      ? 'bg-[#1e73d8] text-white'
                      : 'text-[#b5cde8] hover:text-white'
                  }`}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Inner
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.switchLane(1)}
                  className={`flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                    hud.lane === 1
                      ? 'bg-[#1e73d8] text-white'
                      : 'text-[#b5cde8] hover:text-white'
                  }`}
                >
                  Outer
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Whistle action trigger button */}
              <button
                type="button"
                onClick={() => engineRef.current?.triggerWhistle()}
                className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-[#c92a2a] px-3 py-1.5 text-xs font-extrabold text-[#fff8e2] border border-[#f7d97e]/80 cursor-pointer hover:brightness-110 active:translate-y-0.5 whitespace-nowrap"
              >
                <Wind className="h-3.5 w-3.5" />
                Whistle
              </button>
            </div>

            {/* Coarse-pointer / touch-only throttle pads */}
            <div className="pointer-events-auto hidden [@media(pointer:coarse)]:flex w-full max-w-sm items-center justify-between gap-2">
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchThrottle(-1)}
                onPointerUp={() => engineRef.current?.setTouchThrottle(0)}
                onPointerLeave={() => engineRef.current?.setTouchThrottle(0)}
                className="railway-icon-btn h-11 flex-1 rounded-xl font-display text-sm font-bold"
              >
                Brake
              </button>
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchThrottle(1)}
                onPointerUp={() => engineRef.current?.setTouchThrottle(0)}
                onPointerLeave={() => engineRef.current?.setTouchThrottle(0)}
                className="railway-btn-primary h-11 flex-[1.5] rounded-xl font-display text-sm font-bold"
              >
                Steam Forward
              </button>
              <button
                type="button"
                onPointerDown={() => {
                  engineRef.current?.setTouchThrottle(1);
                  engineRef.current?.setTouchBoost(true);
                }}
                onPointerUp={() => {
                  engineRef.current?.setTouchBoost(false);
                  engineRef.current?.setTouchThrottle(0);
                }}
                onPointerLeave={() => {
                  engineRef.current?.setTouchBoost(false);
                  engineRef.current?.setTouchThrottle(0);
                }}
                className="railway-btn-secondary h-11 flex-1 rounded-xl font-display text-sm font-bold"
              >
                Boost
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#091c34]/60 p-4">
          <div className="railway-cream-panel w-full max-w-sm rounded-3xl p-7 text-center text-[#132f54]">
            <h2 className="font-display text-3xl font-bold text-[#1454a6]">Paused</h2>
            <p className="mt-1 text-sm font-bold text-[#4a6484]">
              {hud.mode === 'express'
                ? `${hud.stopsCompleted}/${hud.totalStops} stations completed · ${hud.score.toLocaleString()} pts`
                : `Lap ${hud.lapsCompleted + 1} · ${hud.starsCollected}/${hud.totalStars} stars`}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="railway-btn-primary font-display rounded-xl py-3 text-lg font-bold cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => handleStart(hud.mode)}
                className="railway-btn-secondary font-display flex items-center justify-center gap-2 rounded-xl py-2.5 text-base font-bold cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Run
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="mt-1 rounded-xl py-2 text-sm font-extrabold text-[#1c4b85] hover:underline cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / TIME-UP MODAL */}
      {(hud.phase === 'victory' || hud.phase === 'timeout') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#091c34]/65 p-4">
          <div className="railway-cream-panel w-full max-w-md rounded-3xl p-7 text-center text-[#132f54]">
            <div className="font-display text-sm font-bold uppercase tracking-wider text-[#c1221f]">
              {hud.phase === 'victory' ? `${hud.rank} Medal · Route Complete` : 'Time Expired'}
            </div>
            <h2 className="font-display mt-1 text-3xl font-bold text-[#1454a6]">
              {hud.phase === 'victory' ? 'Really Useful Engine!' : 'Good Try!'}
            </h2>
            <p className="mt-2 text-sm font-semibold text-[#3f5877]">
              {hud.phase === 'victory'
                ? 'Thomas delivered every passenger across the Island of Sodor right on time.'
                : `You stopped at ${hud.stopsCompleted} of ${hud.totalStops} stations. Whistle early and boost between stops!`}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[#efe5c4] p-3.5 text-center border border-[#d6c592]">
              <div>
                <div className="text-[11px] font-extrabold text-[#685a39]">Score</div>
                <div className="font-display text-xl font-bold text-[#132f54] tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-extrabold text-[#685a39]">Stars</div>
                <div className="font-display text-xl font-bold text-[#b87c0c] tabular-nums">
                  {hud.starsCollected}/{hud.totalStars}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-extrabold text-[#685a39]">Time</div>
                <div className="font-display text-xl font-bold text-[#132f54] tabular-nums">
                  {formatClock(hud.elapsedTime)}
                </div>
              </div>
            </div>

            {hud.bestScore > 0 && (
              <div className="mt-3 text-xs font-extrabold text-[#4a6484] tabular-nums">
                Best Score: {hud.bestScore.toLocaleString()}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => handleStart('express')}
                className="railway-btn-primary font-display flex-1 rounded-xl py-3 text-base font-bold cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="railway-btn-secondary font-display flex-1 rounded-xl py-3 text-base font-bold cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
