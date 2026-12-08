import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Gauge, Hand, Play, Sparkles } from 'lucide-react';
import type { ChitMember, DrawRoundType } from '../types/chit';
import { soundEngine } from '../utils/sound';
import { PowerStrikeBar } from './PowerStrikeBar';

export interface SpinResultStats {
  powerPercent: number;
  peakRpm: number;
}

interface DrawSpinnerStageProps {
  roundType: DrawRoundType;
  roundTitle: string;
  eligiblePool: ChitMember[];
  roundTarget: number;
  roundWinnersCount: number;
  isRoundComplete: boolean;
  nextRoundLabel?: string;
  onNextRound?: () => void;
  onSpinEnd: (winner: ChitMember, stats: SpinResultStats) => void;
}

function getCryptoRandomIndex(max: number): number {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

const DIAL_COLORS_MAIN = ['#065F46', '#F8FAFC', '#D97706', '#1E293B'];
const DIAL_COLORS_PRESENT = ['#0F766E', '#FEF3C7', '#B45309', '#0F172A'];

export const DrawSpinnerStage: React.FC<DrawSpinnerStageProps> = ({
  roundType,
  roundTitle,
  eligiblePool,
  roundTarget,
  roundWinnersCount,
  isRoundComplete,
  nextRoundLabel,
  onNextRound,
  onSpinEnd,
}) => {
  const isPresentRound = roundType === 'consolation_present';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const angleRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const isSpinningRef = useRef<boolean>(false);
  const isHoldShufflingRef = useRef<boolean>(false);
  const holdStartRef = useRef<number>(0);
  const chosenWinnerRef = useRef<ChitMember | null>(null);
  const lastSoundRef = useRef<number>(0);
  const lastShuffleTickRef = useRef<number>(0);
  const lastPegIdxRef = useRef<number>(-1);
  const flapperAngleRef = useRef<number>(0);
  const spinMetaRef = useRef<SpinResultStats>({ powerPercent: 60, peakRpm: 0 });
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const poolRef = useRef<ChitMember[]>(eligiblePool);
  poolRef.current = eligiblePool;

  const [displayTicker, setDisplayTicker] = useState<{
    prev: ChitMember | null;
    current: ChitMember | null;
    next: ChitMember | null;
  }>(() => ({
    prev: eligiblePool[eligiblePool.length - 1] || null,
    current: eligiblePool[0] || null,
    next: eligiblePool[1] || null,
  }));

  const [isSpinning, setIsSpinning] = useState(false);
  const [isHoldShuffling, setIsHoldShuffling] = useState(false);
  const [holdElapsedSec, setHoldElapsedSec] = useState(0);
  const [liveRpm, setLiveRpm] = useState(0);

  // Sync preview ticker when pool or round changes and idle
  useEffect(() => {
    if (!isSpinningRef.current && !isHoldShufflingRef.current) {
      setDisplayTicker({
        prev: eligiblePool.length > 1 ? eligiblePool[eligiblePool.length - 1] : null,
        current: eligiblePool[0] || null,
        next: eligiblePool.length > 1 ? eligiblePool[1] : null,
      });
    }
  }, [eligiblePool, roundType]);

  // Draw fast 16-wedge stylized spinner dial (constant 16 wedges -> always 60fps even with 1,400 members!)
  const drawDial = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = canvas.width / dpr;
    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 14;
    const wheelRadius = outerRadius - 10;
    const colors = isPresentRound ? DIAL_COLORS_PRESENT : DIAL_COLORS_MAIN;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    // Outer bezel
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = isPresentRound ? '#134E4A' : '#0F172A';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius + 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();

    const wedges = 16;
    const slice = (Math.PI * 2) / wedges;
    const angle = angleRef.current;

    for (let i = 0; i < wedges; i++) {
      const start = angle + i * slice;
      const end = start + slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    // Gloss overlay
    const grad = ctx.createRadialGradient(cx, cy, wheelRadius * 0.1, cx, cy, wheelRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rim pegs
    for (let i = 0; i < wedges; i++) {
      const pAngle = angle + i * slice;
      const px = cx + Math.cos(pAngle) * (wheelRadius + 5);
      const py = cy + Math.sin(pAngle) * (wheelRadius + 5);
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
    }

    // Center hub
    const hubR = Math.max(28, wheelRadius * 0.2);
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = isPresentRound ? '#B45309' : '#047857';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(isPresentRound ? 'PRESENT' : 'DRAW', cx, cy - 5);
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(`${poolRef.current.length}`, cx, cy + 8);

    // Top spring flapper
    ctx.save();
    ctx.translate(cx, cy - outerRadius + 3);
    ctx.rotate(flapperAngleRef.current);
    ctx.beginPath();
    ctx.moveTo(-11, -10);
    ctx.lineTo(11, -10);
    ctx.lineTo(3, 20);
    ctx.lineTo(0, 26);
    ctx.lineTo(-3, 20);
    ctx.closePath();
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [isPresentRound]);

  // Setup fixed crisp HiDPI dial size (260px)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = 256;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    drawDial();
  }, [drawDial, roundType]);

  const stepAnimation = useCallback(
    (now: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const pool = poolRef.current;
      if (pool.length === 0) {
        isSpinningRef.current = false;
        isHoldShufflingRef.current = false;
        setIsSpinning(false);
        setIsHoldShuffling(false);
        rafRef.current = null;
        return;
      }

      if (isHoldShufflingRef.current) {
        // Continuous shuffle while user holds "Hold to Shuffle"
        const elapsed = (now - holdStartRef.current) / 1000;
        setHoldElapsedSec(elapsed);
        const targetVel = Math.min(48, 22 + elapsed * 10);
        velocityRef.current += (targetVel - velocityRef.current) * (1 - Math.exp(-8 * dt));
        angleRef.current += velocityRef.current * dt;

        // Rapidly roll through random candidates from COMPLETE eligible pool
        if (now - lastShuffleTickRef.current >= 45) {
          lastShuffleTickRef.current = now;
          const idx = getCryptoRandomIndex(pool.length);
          setDisplayTicker({
            prev: pool[(idx - 1 + pool.length) % pool.length],
            current: pool[idx],
            next: pool[(idx + 1) % pool.length],
          });
        }
      } else if (isSpinningRef.current) {
        angleRef.current += velocityRef.current * dt;

        // Smooth deceleration
        const airDrag = Math.pow(0.68, dt);
        velocityRef.current *= airDrag;
        const friction = velocityRef.current > 5 ? 0.65 : 1.05;
        velocityRef.current = Math.max(0, velocityRef.current - friction * dt);

        // Roll ticker cadence proportional to velocity
        const rollIntervalMs = Math.max(40, Math.min(260, 1200 / Math.max(3, velocityRef.current)));
        if (now - lastShuffleTickRef.current >= rollIntervalMs) {
          lastShuffleTickRef.current = now;
          const idx = getCryptoRandomIndex(pool.length);
          setDisplayTicker({
            prev: pool[(idx - 1 + pool.length) % pool.length],
            current: pool[idx],
            next: pool[(idx + 1) % pool.length],
          });
        }

        if (velocityRef.current <= 0.06) {
          velocityRef.current = 0;
          isSpinningRef.current = false;
          flapperAngleRef.current = 0;
          setIsSpinning(false);
          setLiveRpm(0);

          const winner =
            chosenWinnerRef.current || pool[getCryptoRandomIndex(pool.length)];
          const winnerIdx = pool.findIndex((m) => m.id === winner.id);
          const safeIdx = winnerIdx >= 0 ? winnerIdx : 0;

          setDisplayTicker({
            prev: pool.length > 1 ? pool[(safeIdx - 1 + pool.length) % pool.length] : null,
            current: winner,
            next: pool.length > 1 ? pool[(safeIdx + 1) % pool.length] : null,
          });

          drawDial();
          onSpinEnd(winner, spinMetaRef.current);
          rafRef.current = null;
          return;
        }
      }

      // Peg kicks & sound for the 16-wedge dial
      const pegSlice = (Math.PI * 2) / 16;
      let rel = (-Math.PI / 2 - angleRef.current) % (Math.PI * 2);
      if (rel < 0) rel += Math.PI * 2;
      const pegIdx = Math.floor(rel / pegSlice);
      if (pegIdx !== lastPegIdxRef.current) {
        lastPegIdxRef.current = pegIdx;
        const speedNorm = Math.min(1, velocityRef.current / 36);
        flapperAngleRef.current = -(0.2 + speedNorm * 0.4);
        if (now - lastSoundRef.current >= 32) {
          lastSoundRef.current = now;
          soundEngine.playPegTick(speedNorm);
        }
      }
      flapperAngleRef.current += (0 - flapperAngleRef.current) * (1 - Math.exp(-22 * dt));

      const rpm = Math.round((velocityRef.current * 60) / (Math.PI * 2));
      if (rpm > spinMetaRef.current.peakRpm) {
        spinMetaRef.current.peakRpm = rpm;
      }
      setLiveRpm(rpm);

      drawDial();
      rafRef.current = requestAnimationFrame(stepAnimation);
    },
    [drawDial, onSpinEnd]
  );

  const ensureLoopRunning = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    lastTimeRef.current = 0;
    rafRef.current = requestAnimationFrame(stepAnimation);
  }, [stepAnimation]);

  const startDeceleratingToRandomWinner = useCallback(
    (initialVel: number, powerPercent: number) => {
      const pool = poolRef.current;
      if (pool.length === 0) return;

      // Select true unbiased random winner from the COMPLETE eligible paid pool
      const winnerIdx = getCryptoRandomIndex(pool.length);
      chosenWinnerRef.current = pool[winnerIdx];

      velocityRef.current = initialVel;
      isSpinningRef.current = true;
      isHoldShufflingRef.current = false;
      spinMetaRef.current = {
        powerPercent,
        peakRpm: Math.round((initialVel * 60) / (Math.PI * 2)),
      };

      setIsSpinning(true);
      setIsHoldShuffling(false);
      soundEngine.playStrikeLaunch(powerPercent / 100);
      ensureLoopRunning();
    },
    [ensureLoopRunning]
  );

  // Hold-to-Shuffle handlers
  const handleHoldStart = () => {
    if (isSpinning || isRoundComplete || eligiblePool.length === 0) return;
    isHoldShufflingRef.current = true;
    holdStartRef.current = performance.now();
    setHoldElapsedSec(0);
    setIsHoldShuffling(true);
    ensureLoopRunning();
  };

  const handleHoldRelease = () => {
    if (!isHoldShufflingRef.current) return;
    const heldSec = (performance.now() - holdStartRef.current) / 1000;
    const power01 = Math.min(1, Math.max(0.25, heldSec / 2.2));
    const releaseVel = Math.max(16, Math.min(52, 18 + heldSec * 14));
    setHoldElapsedSec(0);
    startDeceleratingToRandomWinner(releaseVel, Math.round(power01 * 100));
  };

  const handlePowerBarStrike = (power01: number) => {
    if (isSpinning || isHoldShuffling || isRoundComplete || eligiblePool.length === 0) return;
    const vel = 10 + Math.pow(power01, 1.2) * 42;
    startDeceleratingToRandomWinner(vel, Math.round(power01 * 100));
  };

  const handleQuickSpin = () => {
    if (isSpinning || isHoldShuffling || isRoundComplete || eligiblePool.length === 0) return;
    startDeceleratingToRandomWinner(28 + Math.random() * 12, 72);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const disabled = isSpinning || isRoundComplete || eligiblePool.length === 0;

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 shadow-xs transition-colors ${
        isPresentRound
          ? 'bg-linear-to-br from-amber-50/60 via-white to-teal-50/50 border-amber-300'
          : 'bg-white border-slate-200'
      }`}
    >
      {/* Round Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {isPresentRound
                ? 'Dedicated Present-Members Spinner (Max 75 Limit)'
                : 'Primary Draw Spinner · Full Eligible Pool'}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            {roundTitle}
          </h2>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums">
          <div>
            <span className="text-slate-500">Eligible Pool</span>
            <div className="font-mono text-base font-bold text-slate-900">
              {eligiblePool.length}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500">Round Progress</span>
            <div className="font-mono text-base font-bold text-emerald-700">
              {roundWinnersCount} / {roundTarget}
            </div>
          </div>
        </div>
      </div>

      {/* Spinner + Rolling Number Ticker + Controls */}
      <div className="flex flex-col lg:flex-row items-center gap-6">
        {/* Left: Compact Fast 60fps Spinner Dial + Live Rolling Number Drum */}
        <div className="flex-1 flex flex-col items-center w-full">
          {/* Live Rolling Number Ticker (shows 1 -> 2 -> ... rolling from full pool) */}
          <div className="w-full max-w-md mb-4 bg-slate-900 text-white rounded-xl p-3.5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
              <span>
                {isHoldShuffling
                  ? `Shuffling full pool (${eligiblePool.length}) · Held ${holdElapsedSec.toFixed(1)}s`
                  : isSpinning
                  ? `Drawing from ${eligiblePool.length} eligible numbers...`
                  : isRoundComplete
                  ? 'Round target completed'
                  : `Ready to draw from ${eligiblePool.length} eligible numbers`}
              </span>
              <span className="font-mono font-semibold text-amber-400 tabular-nums">
                {isSpinning || isHoldShuffling ? `${liveRpm} RPM` : 'Idle'}
              </span>
            </div>

            <div className="flex items-center justify-center gap-3 py-1">
              <span className="font-mono text-sm text-slate-500 tabular-nums w-16 text-right truncate">
                {displayTicker.prev ? displayTicker.prev.chitNo : '—'}
              </span>

              <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-emerald-600 text-white shadow-inner min-w-[180px] justify-center">
                <span className="font-mono text-2xl font-extrabold tabular-nums">
                  {displayTicker.current ? displayTicker.current.chitNo : '—'}
                </span>
                {displayTicker.current && (
                  <span className="text-sm font-medium text-emerald-50 truncate max-w-[130px]">
                    {displayTicker.current.name}
                  </span>
                )}
              </div>

              <span className="font-mono text-sm text-slate-500 tabular-nums w-16 text-left truncate">
                {displayTicker.next ? displayTicker.next.chitNo : '—'}
              </span>
            </div>
          </div>

          {/* 60fps Stylized Spinner Dial */}
          <canvas
            ref={canvasRef}
            className="rounded-full shadow-md select-none"
            aria-label={`${roundTitle} animated draw spinner`}
          />

          {/* Action Buttons: Hold to Shuffle + Quick Spin */}
          <div className="flex flex-wrap items-center justify-center gap-3 mt-5 w-full max-w-md">
            <button
              type="button"
              disabled={disabled}
              onPointerDown={(e) => {
                if (disabled) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                handleHoldStart();
              }}
              onPointerUp={(e) => {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                handleHoldRelease();
              }}
              onPointerCancel={handleHoldRelease}
              className={`flex-1 min-w-[180px] py-3 px-5 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 select-none touch-none transition-all ${
                disabled
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : isHoldShuffling
                  ? 'bg-amber-600 text-white scale-[0.98] shadow-inner ring-4 ring-amber-400/30'
                  : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
              }`}
            >
              <Hand className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">
                {isHoldShuffling
                  ? `Shuffling... Release to Pick (${holdElapsedSec.toFixed(1)}s)`
                  : isSpinning
                  ? 'Picking Winner...'
                  : 'Hold to Shuffle'}
              </span>
            </button>

            <button
              type="button"
              disabled={disabled || isHoldShuffling}
              onClick={handleQuickSpin}
              className="py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 font-display font-semibold text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 text-emerald-700" />
              Quick Spin
            </button>
          </div>

          {isRoundComplete && (
            <div className="mt-4 flex flex-col items-center gap-2 text-center">
              <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-600" />
                All {roundTarget} winners for {roundTitle} have been selected.
              </div>
              {nextRoundLabel && onNextRound && (
                <button
                  type="button"
                  onClick={onNextRound}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Continue to {nextRoundLabel} →
                </button>
              )}
            </div>
          )}

          {eligiblePool.length === 0 && !isRoundComplete && (
            <div className="mt-3 text-xs font-medium text-rose-700 flex items-center gap-1.5">
              <Gauge className="w-4 h-4" />
              No eligible paid members in this round&apos;s pool. Check filters or mark Present members.
            </div>
          )}
        </div>

        {/* Right: Effort-Based Power Strike Bar */}
        <div className="flex items-center justify-center w-full lg:w-auto">
          <PowerStrikeBar
            disabled={disabled || isHoldShuffling}
            memberCount={eligiblePool.length}
            currentRpm={liveRpm}
            onStrike={handlePowerBarStrike}
          />
        </div>
      </div>
    </div>
  );
};
