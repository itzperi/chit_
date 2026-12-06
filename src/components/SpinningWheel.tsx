import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef, useCallback } from 'react';
import type { ChitMember } from '../types/chit';
import { soundEngine } from '../utils/sound';

export interface SpinStats {
  powerPercent: number;
  peakRpm: number;
}

export interface SpinningWheelHandle {
  launchWithPower: (power01: number) => void;
  stopImmediate: () => void;
}

interface SpinningWheelProps {
  members: ChitMember[];
  onSpinStart?: (powerPercent: number) => void;
  onSpinEnd: (winner: ChitMember, stats: SpinStats) => void;
  onSpeedChange?: (rpm: number, isSpinning: boolean) => void;
}

const SEGMENT_PALETTE = [
  { bg: '#065F46', text: '#FFFFFF' }, // Deep Emerald
  { bg: '#F8FAFC', text: '#0F172A' }, // Crisp Ivory Slate
  { bg: '#D97706', text: '#FFFFFF' }, // Rich Brass Amber
  { bg: '#1E293B', text: '#FFFFFF' }, // Deep Slate Navy
  { bg: '#0D9488', text: '#FFFFFF' }, // Teal
  { bg: '#FEF3C7', text: '#78350F' }, // Warm Gold Cream
  { bg: '#B91C1C', text: '#FFFFFF' }, // Ruby Crimson
  { bg: '#334155', text: '#FFFFFF' }, // Charcoal Slate
];

function getSegmentStyle(index: number, total: number) {
  const paletteLen = SEGMENT_PALETTE.length;
  // Prevent first and last segment from sharing the same color when wrapping around
  if (total > 1 && index === total - 1 && index % paletteLen === 0) {
    return SEGMENT_PALETTE[1];
  }
  return SEGMENT_PALETTE[index % paletteLen];
}

export const SpinningWheel = forwardRef<SpinningWheelHandle, SpinningWheelProps>(
  ({ members, onSpinStart, onSpinEnd, onSpeedChange }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);

    // Physics state stored in refs for 60fps+ lock-free rAF rendering
    const angleRef = useRef<number>(0);
    const velocityRef = useRef<number>(0);
    const isSpinningRef = useRef<boolean>(false);
    const flapperAngleRef = useRef<number>(0);
    const lastPegIndexRef = useRef<number>(-1);
    const spinMetaRef = useRef<{ powerPercent: number; peakRpm: number }>({
      powerPercent: 0,
      peakRpm: 0,
    });
    const rafIdRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);

    // Direct wheel drag-to-spin state
    const dragRef = useRef<{
      active: boolean;
      lastPointerAngle: number;
      lastTimestamp: number;
      angularSpeed: number;
    }>({
      active: false,
      lastPointerAngle: 0,
      lastTimestamp: 0,
      angularSpeed: 0,
    });

    const [currentPointerMember, setCurrentPointerMember] = useState<ChitMember | null>(
      members.length > 0 ? members[0] : null
    );
    const [liveRpm, setLiveRpm] = useState<number>(0);
    const [isSpinningState, setIsSpinningState] = useState<boolean>(false);

    const membersRef = useRef(members);
    membersRef.current = members;

    const getWinnerAtAngle = useCallback((angle: number, list: ChitMember[]): ChitMember | null => {
      if (list.length === 0) return null;
      const sliceAngle = (Math.PI * 2) / list.length;
      // Top pointer sits at -PI/2 radians (12 o'clock)
      const pointerAngle = -Math.PI / 2;
      let relative = (pointerAngle - angle) % (Math.PI * 2);
      if (relative < 0) relative += Math.PI * 2;
      const index = Math.floor(relative / sliceAngle) % list.length;
      return list[index] || list[0];
    }, []);

    const drawWheel = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      const cx = width / 2;
      const cy = height / 2;
      const outerRadius = Math.min(cx, cy) - 18;
      const wheelRadius = outerRadius - 12;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const list = membersRef.current;
      const angle = angleRef.current;

      // Outer shadow halo
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.restore();

      // Metallic outer bezel ring
      const bezelGrad = ctx.createLinearGradient(cx - outerRadius, cy - outerRadius, cx + outerRadius, cy + outerRadius);
      bezelGrad.addColorStop(0, '#334155');
      bezelGrad.addColorStop(0.5, '#0F172A');
      bezelGrad.addColorStop(1, '#1E293B');

      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrad;
      ctx.fill();

      // Subtle inner brass trim ring
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (list.length === 0) {
        // Empty wheel state
        ctx.beginPath();
        ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('No Paid Members Loaded', cx, cy - 10);
        ctx.font = '400 13px "DM Sans", sans-serif';
        ctx.fillText('Upload an Excel sheet from the footer', cx, cy + 14);
        ctx.restore();
        return;
      }

      const sliceAngle = (Math.PI * 2) / list.length;

      // Draw segments
      for (let i = 0; i < list.length; i++) {
        const startAngle = angle + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;
        const style = getSegmentStyle(i, list.length);

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelRadius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = style.bg;
        ctx.fill();

        // Crisp hairline divider
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = list.length > 40 ? 0.75 : 1.5;
        ctx.stroke();

        // Draw segment label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(startAngle + sliceAngle / 2);

        const labelText = list[i].chitNo;
        const showName = list.length <= 16 && list[i].name && list[i].name !== `Member ${list[i].chitNo}`;

        let fontSize = 18;
        if (list.length > 60) fontSize = 9;
        else if (list.length > 40) fontSize = 11;
        else if (list.length > 26) fontSize = 13;
        else if (list.length > 16) fontSize = 15;

        ctx.fillStyle = style.text;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        const textRadius = wheelRadius - 20;
        if (showName) {
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          ctx.fillText(labelText, textRadius, -6, wheelRadius * 0.45);
          ctx.font = `500 ${Math.max(10, fontSize - 5)}px "DM Sans", sans-serif`;
          ctx.globalAlpha = 0.88;
          const shortName = list[i].name.length > 13 ? list[i].name.slice(0, 12) + '…' : list[i].name;
          ctx.fillText(shortName, textRadius, 9, wheelRadius * 0.48);
        } else {
          ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
          ctx.fillText(labelText, textRadius, 0, wheelRadius * 0.55);
        }
        ctx.restore();
      }

      // Subtle radial gloss overlay for depth
      const innerShadow = ctx.createRadialGradient(cx, cy, wheelRadius * 0.2, cx, cy, wheelRadius);
      innerShadow.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      innerShadow.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
      innerShadow.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
      ctx.fillStyle = innerShadow;
      ctx.fill();

      // Draw brass rim pegs at every segment boundary
      const pegRadius = list.length > 50 ? 2.5 : list.length > 28 ? 3.2 : 4.2;
      const pegOrbit = wheelRadius + 6;
      for (let i = 0; i < list.length; i++) {
        const pegAngle = angle + i * sliceAngle;
        const px = cx + Math.cos(pegAngle) * pegOrbit;
        const py = cy + Math.sin(pegAngle) * pegOrbit;

        ctx.beginPath();
        ctx.arc(px, py, pegRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#FBBF24';
        ctx.fill();
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Center Hub Cap
      const hubRadius = Math.max(30, wheelRadius * 0.135);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.restore();

      const hubGrad = ctx.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, hubRadius);
      hubGrad.addColorStop(0, '#10B981');
      hubGrad.addColorStop(1, '#047857');
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(isSpinningRef.current ? 'LIVE' : 'CHIT', cx, cy);

      // Top 12-o'clock Spring-Loaded Flapper Pointer
      ctx.save();
      const pivotX = cx;
      const pivotY = cy - outerRadius + 4;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(flapperAngleRef.current);

      // Pointer shadow
      ctx.shadowColor = 'rgba(15, 23, 42, 0.4)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;

      // Pointer body (tapered brass & crimson striker)
      ctx.beginPath();
      ctx.moveTo(-13, -14);
      ctx.lineTo(13, -14);
      ctx.lineTo(4, 24);
      ctx.lineTo(0, 32);
      ctx.lineTo(-4, 24);
      ctx.closePath();
      ctx.fillStyle = '#DC2626';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      // Pointer pivot rivet
      ctx.beginPath();
      ctx.arc(0, -6, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }, []);

    // ResizeObserver for crisp HiDPI canvas sizing
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const updateSize = () => {
        const rect = container.getBoundingClientRect();
        const size = Math.max(280, Math.min(rect.width, 560));
        const dpr = window.devicePixelRatio || 1;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        drawWheel();
      };

      updateSize();
      const observer = new ResizeObserver(updateSize);
      observer.observe(container);
      return () => observer.disconnect();
    }, [drawWheel]);

    // Redraw when members list changes
    useEffect(() => {
      const current = getWinnerAtAngle(angleRef.current, members);
      setCurrentPointerMember(current);
      drawWheel();
    }, [members, drawWheel, getWinnerAtAngle]);

    const stepPhysics = useCallback(
      (timestamp: number) => {
        if (!lastTimeRef.current) lastTimeRef.current = timestamp;
        const dt = Math.min(0.05, (timestamp - lastTimeRef.current) / 1000);
        lastTimeRef.current = timestamp;

        const list = membersRef.current;
        if (list.length === 0) {
          isSpinningRef.current = false;
          setIsSpinningState(false);
          rafIdRef.current = null;
          return;
        }

        if (isSpinningRef.current) {
          // Advance wheel angle
          angleRef.current += velocityRef.current * dt;

          // Realistic dual-stage damping:
          // 1) Air/magnetic eddy drag proportional to velocity
          // 2) Bearing friction that creates dramatic late-stage crawl
          const airDrag = Math.pow(0.73, dt);
          velocityRef.current *= airDrag;

          const bearingFriction = velocityRef.current > 4 ? 0.55 : 0.92;
          velocityRef.current = Math.max(0, velocityRef.current - bearingFriction * dt);

          // Check peg crossing at 12 o'clock (-PI/2)
          const sliceAngle = (Math.PI * 2) / list.length;
          let rel = (-Math.PI / 2 - angleRef.current) % (Math.PI * 2);
          if (rel < 0) rel += Math.PI * 2;
          const pegIdx = Math.floor(rel / sliceAngle);

          if (pegIdx !== lastPegIndexRef.current) {
            lastPegIndexRef.current = pegIdx;
            const speedNorm = Math.min(1, velocityRef.current / 36);
            // Flapper deflects left/counter-clockwise as pegs sweep clockwise past top
            flapperAngleRef.current = -(0.22 + speedNorm * 0.42);
            soundEngine.playPegTick(speedNorm);

            const pointed = list[pegIdx] || list[0];
            setCurrentPointerMember(pointed);
          }

          // Update RPM display
          const rpm = Math.round((velocityRef.current * 60) / (Math.PI * 2));
          if (rpm > spinMetaRef.current.peakRpm) {
            spinMetaRef.current.peakRpm = rpm;
          }
          setLiveRpm(rpm);
          onSpeedChange?.(rpm, true);

          // Flapper spring recovery
          flapperAngleRef.current += (0 - flapperAngleRef.current) * (1 - Math.exp(-24 * dt));

          // Stop condition
          if (velocityRef.current <= 0.04) {
            velocityRef.current = 0;
            isSpinningRef.current = false;
            flapperAngleRef.current = 0;
            setIsSpinningState(false);
            setLiveRpm(0);
            onSpeedChange?.(0, false);

            const winner = getWinnerAtAngle(angleRef.current, list);
            setCurrentPointerMember(winner);
            drawWheel();

            if (winner) {
              onSpinEnd(winner, {
                powerPercent: spinMetaRef.current.powerPercent,
                peakRpm: spinMetaRef.current.peakRpm,
              });
            }
            rafIdRef.current = null;
            return;
          }

          drawWheel();
          rafIdRef.current = requestAnimationFrame(stepPhysics);
        } else {
          // Settle flapper smoothly if idle
          if (Math.abs(flapperAngleRef.current) > 0.005) {
            flapperAngleRef.current += (0 - flapperAngleRef.current) * (1 - Math.exp(-20 * dt));
            drawWheel();
            rafIdRef.current = requestAnimationFrame(stepPhysics);
          } else {
            flapperAngleRef.current = 0;
            rafIdRef.current = null;
          }
        }
      },
      [drawWheel, getWinnerAtAngle, onSpeedChange, onSpinEnd]
    );

    const startPhysicsLoop = useCallback(() => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      lastTimeRef.current = 0;
      rafIdRef.current = requestAnimationFrame(stepPhysics);
    }, [stepPhysics]);

    const launchWithVelocity = useCallback(
      (initialVel: number, powerPercent: number) => {
        if (membersRef.current.length === 0) return;

        // Slight ±1.5% natural variance so draws are always fair
        const variance = 0.985 + Math.random() * 0.03;
        const finalVel = Math.max(4.5, Math.min(62, initialVel * variance));
        const peakRpm = Math.round((finalVel * 60) / (Math.PI * 2));

        velocityRef.current = finalVel;
        isSpinningRef.current = true;
        spinMetaRef.current = { powerPercent, peakRpm };

        setIsSpinningState(true);
        soundEngine.playStrikeLaunch(powerPercent / 100);
        onSpinStart?.(powerPercent);
        startPhysicsLoop();
      },
      [onSpinStart, startPhysicsLoop]
    );

    useImperativeHandle(
      ref,
      () => ({
        launchWithPower: (power01: number) => {
          const clamped = Math.max(0.08, Math.min(1, power01));
          // Non-linear effort curve: small effort -> gentle spin, heavy carry/strike -> blazing high RPM
          const vel = 7 + Math.pow(clamped, 1.25) * 48;
          const pct = Math.round(clamped * 100);
          launchWithVelocity(vel, pct);
        },
        stopImmediate: () => {
          velocityRef.current = 0;
          isSpinningRef.current = false;
          setIsSpinningState(false);
          setLiveRpm(0);
          onSpeedChange?.(0, false);
          drawWheel();
        },
      }),
      [drawWheel, launchWithVelocity, onSpeedChange]
    );

    // Cleanup rAF on unmount
    useEffect(() => {
      return () => {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }
      };
    }, []);

    // Direct drag-on-wheel interaction (spinthewheel.io style!)
    const getPointerAngle = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return 0;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(clientY - cy, clientX - cx);
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isSpinningRef.current || membersRef.current.length === 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        lastPointerAngle: getPointerAngle(e.clientX, e.clientY),
        lastTimestamp: performance.now(),
        angularSpeed: 0,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current.active) return;
      const now = performance.now();
      const newAngle = getPointerAngle(e.clientX, e.clientY);
      let delta = newAngle - dragRef.current.lastPointerAngle;

      // Unwrap angle across -PI / +PI boundary
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;

      const dt = Math.max(0.004, (now - dragRef.current.lastTimestamp) / 1000);
      const instantSpeed = delta / dt;

      // Smooth exponential average for flick speed
      dragRef.current.angularSpeed = dragRef.current.angularSpeed * 0.55 + instantSpeed * 0.45;
      dragRef.current.lastPointerAngle = newAngle;
      dragRef.current.lastTimestamp = now;

      angleRef.current += delta;

      // Update peg tick while dragging manually
      const list = membersRef.current;
      const sliceAngle = (Math.PI * 2) / list.length;
      let rel = (-Math.PI / 2 - angleRef.current) % (Math.PI * 2);
      if (rel < 0) rel += Math.PI * 2;
      const pegIdx = Math.floor(rel / sliceAngle);
      if (pegIdx !== lastPegIndexRef.current) {
        lastPegIndexRef.current = pegIdx;
        soundEngine.playPegTick(0.25);
        setCurrentPointerMember(list[pegIdx] || list[0]);
      }

      drawWheel();
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }

      const speed = Math.abs(dragRef.current.angularSpeed);
      if (speed > 2.2) {
        // Launch clockwise or forward with flick speed
        const clampedVel = Math.min(55, Math.max(7, speed * 1.45));
        const powerPct = Math.min(100, Math.max(12, Math.round(((clampedVel - 7) / 48) * 100)));
        launchWithVelocity(clampedVel, powerPct);
      }
    };

    return (
      <div className="flex flex-col items-center w-full">
        {/* Live Pointer Indicator Bar */}
        <div className="flex items-center justify-between w-full max-w-[540px] mb-3 px-1">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span className="text-slate-500">Pointer</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {currentPointerMember ? currentPointerMember.chitNo : '—'}
            </span>
            {currentPointerMember && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-slate-700 font-medium truncate max-w-[170px]">
                  {currentPointerMember.name}
                </span>
              </>
            )}
          </div>
          <div className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
            {isSpinningState ? `${liveRpm} RPM` : 'Ready'}
          </div>
        </div>

        {/* Wheel Canvas Stage */}
        <div
          ref={containerRef}
          className="relative flex items-center justify-center w-full max-w-[540px] aspect-square select-none"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`touch-none rounded-full transition-transform duration-150 ${
              isSpinningState ? 'cursor-wait' : 'cursor-grab active:cursor-grabbing'
            }`}
            aria-label="Chit fund spinning wheel"
          />
        </div>
      </div>
    );
  }
);

SpinningWheel.displayName = 'SpinningWheel';
