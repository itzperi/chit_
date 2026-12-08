import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Gauge, Hand, Play, Sparkles, Undo2 } from 'lucide-react';
import type { ChitMember, DrawRoundType, DrawWinner } from '../types/chit';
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
  presentWheelLimit: number;
  roundTarget: number;
  roundWinnersCount: number;
  isRoundComplete: boolean;
  lastWinner: DrawWinner | null;
  onDeleteLastDraw: () => void;
  nextRoundLabel?: string;
  onNextRound?: () => void;
  onSpinEnd: (winner: ChitMember, stats: SpinResultStats) => void;
}

interface SoapBubble {
  baseAngle: number;
  orbitRx: number;
  orbitRy: number;
  orbitSpeed: number;
  radius: number;
  jumpPhase: number;
  jumpSpeed: number;
  jumpHeight: number;
  hueOffset: number;
  chitNo: string;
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
const DIAL_COLORS_PRESENT = ['#065F46', '#FEF3C7', '#0F766E', '#B45309', '#1E293B'];

function draw3DSoapBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hue: number,
  label: string,
  isHighlightedWinner = false
) {
  ctx.save();

  // Soft drop glow beneath bubble
  if (isHighlightedWinner) {
    ctx.shadowColor = 'rgba(16, 185, 129, 0.45)';
    ctx.shadowBlur = 24;
  } else {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
  }

  // Translucent spherical interior with iridescent rim
  const sphereGrad = ctx.createRadialGradient(
    x - r * 0.28,
    y - r * 0.28,
    r * 0.08,
    x,
    y,
    r
  );

  if (isHighlightedWinner) {
    sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    sphereGrad.addColorStop(0.45, 'rgba(209, 250, 229, 0.72)');
    sphereGrad.addColorStop(0.78, 'rgba(16, 185, 129, 0.55)');
    sphereGrad.addColorStop(0.94, 'rgba(245, 158, 11, 0.85)');
    sphereGrad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
  } else {
    sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    sphereGrad.addColorStop(0.48, `hsla(${hue}, 82%, 88%, 0.34)`);
    sphereGrad.addColorStop(0.82, `hsla(${(hue + 55) % 360}, 85%, 72%, 0.48)`);
    sphereGrad.addColorStop(0.95, `hsla(${(hue + 140) % 360}, 90%, 76%, 0.72)`);
    sphereGrad.addColorStop(1, 'rgba(255, 255, 255, 0.9)');
  }

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = sphereGrad;
  ctx.fill();

  // Crisp soap-film outer rim
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = isHighlightedWinner ? 2.6 : 1.15;
  ctx.strokeStyle = isHighlightedWinner
    ? 'rgba(245, 158, 11, 0.95)'
    : `hsla(${(hue + 110) % 360}, 85%, 68%, 0.75)`;
  ctx.stroke();

  // Primary glossy specular highlight arc (top-left)
  ctx.save();
  ctx.translate(x - r * 0.34, y - r * 0.34);
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.28, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.fill();
  ctx.restore();

  // Secondary tiny bounce glint (bottom-right)
  ctx.beginPath();
  ctx.arc(x + r * 0.38, y + r * 0.38, Math.max(1.5, r * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fill();

  // Crisp member number inside the soap bubble
  const fontSize = isHighlightedWinner
    ? Math.max(18, Math.round(r * 0.44))
    : Math.max(8, Math.min(11, Math.round(r * 0.54)));
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isHighlightedWinner ? '#064E3B' : '#0F172A';
  ctx.fillText(label, x, y + 0.5);

  ctx.restore();
}

export const DrawSpinnerStage: React.FC<DrawSpinnerStageProps> = ({
  roundType,
  roundTitle,
  eligiblePool,
  presentWheelLimit,
  roundTarget,
  roundWinnersCount,
  isRoundComplete,
  lastWinner,
  onDeleteLastDraw,
  nextRoundLabel,
  onNextRound,
  onSpinEnd,
}) => {
  const isPresentRound = roundType === 'consolation_present';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // For Round 3, slice pool to the admin-configured N numbers limit (max 75)
  const wheelMembers = useMemo(() => {
    if (!isPresentRound) return eligiblePool;
    const cap = Math.max(1, Math.min(75, presentWheelLimit || 50));
    return eligiblePool.slice(0, cap);
  }, [eligiblePool, isPresentRound, presentWheelLimit]);

  const poolRef = useRef<ChitMember[]>(wheelMembers);
  poolRef.current = wheelMembers;

  const fullPoolRef = useRef<ChitMember[]>(eligiblePool);
  fullPoolRef.current = eligiblePool;

  const angleRef = useRef<number>(0);
  const startAngleRef = useRef<number>(0);
  const targetAngleRef = useRef<number>(0);
  const spinStartTimeRef = useRef<number>(0);
  const spinDurationMsRef = useRef<number>(4500);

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
  const clockRef = useRef<number>(0);
  const spinProgressRef = useRef<number>(0);
  const settleTimeoutRef = useRef<number | null>(null);

  // 3D soap bubbles orbiting/jumping around the wheel in Rounds 1 & 2
  const bubblesRef = useRef<SoapBubble[]>([]);

  const [isSpinning, setIsSpinning] = useState(false);
  const [isHoldShuffling, setIsHoldShuffling] = useState(false);
  const [holdElapsedSec, setHoldElapsedSec] = useState(0);
  const [liveRpm, setLiveRpm] = useState(0);
  const [rollingChitNo, setRollingChitNo] = useState<string>(
    () => wheelMembers[0]?.chitNo || '—'
  );

  // Initialize / refresh 3D soap bubbles from eligible pool
  const initBubbles = useCallback((pool: ChitMember[]) => {
    const count = Math.min(44, Math.max(18, pool.length || 24));
    const list: SoapBubble[] = [];
    for (let i = 0; i < count; i++) {
      const ring = i % 2;
      const member = pool.length > 0 ? pool[i % pool.length] : null;
      list.push({
        baseAngle: (i / count) * Math.PI * 2 + (ring * 0.14),
        orbitRx: ring === 0 ? 156 + (i % 5) * 9 : 196 + (i % 4) * 11,
        orbitRy: ring === 0 ? 142 + (i % 5) * 8 : 172 + (i % 4) * 8,
        orbitSpeed: (ring === 0 ? 0.34 : -0.24) + (i % 3) * 0.04,
        radius: ring === 0 ? 15 + (i % 4) * 2.2 : 13 + (i % 4) * 2,
        jumpPhase: i * 0.72,
        jumpSpeed: 4.5 + (i % 5) * 1.1,
        jumpHeight: 14 + (i % 4) * 6,
        hueOffset: (i * 29) % 360,
        chitNo: member ? member.chitNo : String(i + 1),
      });
    }
    bubblesRef.current = list;
  }, []);

  useEffect(() => {
    initBubbles(eligiblePool);
    if (!isSpinningRef.current && !isHoldShufflingRef.current) {
      setRollingChitNo(wheelMembers[0]?.chitNo || '—');
    }
  }, [eligiblePool, wheelMembers, initBubbles, roundType]);

  // Draw Round 1 & 2 Stage: Compact Wheel (tiny numbers only) + Jumping 3D Soap Bubbles
  const drawBubbleWheelStage = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    const cx = width / 2;
    const cy = height / 2 + 8;
    const outerRadius = 118;
    const wheelRadius = outerRadius - 9;
    const pool = fullPoolRef.current;
    const t = clockRef.current;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Subtle soft atmospheric stage halo behind wheel & bubbles
    const bgGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
    bgGlow.addColorStop(0, 'rgba(16, 185, 129, 0.09)');
    bgGlow.addColorStop(0.6, 'rgba(14, 165, 233, 0.05)');
    bgGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, width, height);

    // 1) Draw Central Compact Spinning Wheel (ONLY very small numbers visible on wheel)
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius + 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();

    const wedges = 24;
    const slice = (Math.PI * 2) / wedges;
    const angle = angleRef.current;

    for (let i = 0; i < wedges; i++) {
      const start = angle + i * slice;
      const end = start + slice;
      const bgColor = DIAL_COLORS_MAIN[i % DIAL_COLORS_MAIN.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Very small number on each wedge
      const sampleMember =
        pool.length > 0
          ? pool[(i * Math.max(1, Math.floor(pool.length / wedges))) % pool.length]
          : null;
      const wedgeNum = sampleMember ? sampleMember.chitNo : String(i + 1);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.fillStyle = bgColor === '#F8FAFC' ? '#0F172A' : '#FFFFFF';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(wedgeNum, wheelRadius - 7, 0);
      ctx.restore();
    }

    // Gloss sheen
    const grad = ctx.createRadialGradient(cx, cy, wheelRadius * 0.1, cx, cy, wheelRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rim pegs
    for (let i = 0; i < wedges; i++) {
      const pAngle = angle + i * slice;
      const px = cx + Math.cos(pAngle) * (wheelRadius + 4.5);
      const py = cy + Math.sin(pAngle) * (wheelRadius + 4.5);
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
    }

    // Center hub
    const hubR = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = '#047857';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PAID', cx, cy - 5);
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(`${pool.length}`, cx, cy + 7);

    // Top spring flapper
    ctx.save();
    ctx.translate(cx, cy - outerRadius + 2);
    ctx.rotate(flapperAngleRef.current);
    ctx.beginPath();
    ctx.moveTo(-9, -9);
    ctx.lineTo(9, -9);
    ctx.lineTo(2.5, 17);
    ctx.lineTo(0, 22);
    ctx.lineTo(-2.5, 17);
    ctx.closePath();
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    // 2) Draw Jumping 3D Soap Bubbles near/around the spinning wheel
    const activeMotion = isSpinningRef.current || isHoldShufflingRef.current;
    const speedIntensity = activeMotion ? Math.max(0.45, Math.min(1.6, velocityRef.current / 20)) : 0.16;

    const bubbles = bubblesRef.current;
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const theta = b.baseAngle + t * b.orbitSpeed * (activeMotion ? 1.7 : 0.45);
      const hop = activeMotion
        ? Math.abs(Math.sin(t * b.jumpSpeed + b.jumpPhase)) * b.jumpHeight * speedIntensity
        : Math.sin(t * 1.6 + b.jumpPhase) * 4;
      const radialBreath = Math.sin(t * 2.1 + b.jumpPhase) * (activeMotion ? 8 : 3);

      const bx = cx + Math.cos(theta) * (b.orbitRx + radialBreath);
      const by = cy + Math.sin(theta) * (b.orbitRy + radialBreath * 0.6) - hop;

      const clampedX = Math.max(b.radius + 6, Math.min(width - b.radius - 6, bx));
      const clampedY = Math.max(b.radius + 6, Math.min(height - b.radius - 6, by));
      const hue = (b.hueOffset + t * 35 + now * 0.01) % 360;

      draw3DSoapBubble(ctx, clampedX, clampedY, b.radius, hue, b.chitNo, false);
    }

    // 3) When the result is close, grow the chosen winning 3D soap bubble BIG!
    const progress = spinProgressRef.current;
    if (isSpinningRef.current && chosenWinnerRef.current && progress >= 0.58) {
      const growT = Math.min(1, (progress - 0.58) / 0.36);
      // Springy pop curve from small (14px) -> BIG (66px)
      const easeOutBack =
        growT < 1
          ? 1 + 2.1 * Math.pow(growT - 1, 3) + 1.1 * Math.pow(growT - 1, 2)
          : 1;
      const bigR = Math.max(14, Math.min(72, 14 + 54 * easeOutBack));
      const floatLift = Math.sin(t * 6) * 3;
      draw3DSoapBubble(
        ctx,
        cx,
        cy - 8 + floatLift,
        bigR,
        152,
        chosenWinnerRef.current.chitNo,
        true
      );
    }

    ctx.restore();
  }, []);

  // Draw Round 3 Stage: BIG Dedicated Present-Members Wheel with up to N slices
  const drawPresentBigWheel = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = canvas.width / dpr;
    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 18;
    const wheelRadius = outerRadius - 14;
    const members = poolRef.current;
    const count = Math.max(1, members.length);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    // Luxury outer wooden/obsidian bezel
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius - 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.stroke();

    const slice = (Math.PI * 2) / count;
    const angle = angleRef.current;

    for (let i = 0; i < count; i++) {
      const start = angle + i * slice;
      const end = start + slice;
      const fill = DIAL_COLORS_PRESENT[i % DIAL_COLORS_PRESENT.length];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = count > 40 ? 0.85 : 1.35;
      ctx.stroke();

      // Member number inside wedge
      if (members[i]) {
        const isLightSlice = fill === '#FEF3C7';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + slice / 2);
        ctx.fillStyle = isLightSlice ? '#0F172A' : '#FFFFFF';
        const fontSize =
          count <= 16 ? 15 : count <= 30 ? 12.5 : count <= 50 ? 10.5 : 8.5;
        ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(members[i].chitNo, wheelRadius - 14, 0);
        ctx.restore();
      }
    }

    // Subtle gloss dome
    const grad = ctx.createRadialGradient(cx, cy, wheelRadius * 0.12, cx, cy, wheelRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rim pegs
    for (let i = 0; i < count; i++) {
      const pAngle = angle + i * slice;
      const px = cx + Math.cos(pAngle) * (wheelRadius + 7);
      const py = cy + Math.sin(pAngle) * (wheelRadius + 7);
      ctx.beginPath();
      ctx.arc(px, py, count > 45 ? 2.6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
    }

    // Center hub
    const hubR = 44;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = '#B45309';
    ctx.fill();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PRESENT', cx, cy - 8);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(`${members.length} NOs`, cx, cy + 9);

    // Top spring flapper
    ctx.save();
    ctx.translate(cx, cy - outerRadius + 4);
    ctx.rotate(flapperAngleRef.current);
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.lineTo(14, -12);
    ctx.lineTo(4, 26);
    ctx.lineTo(0, 34);
    ctx.lineTo(-4, 26);
    ctx.closePath();
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, []);

  const drawFrame = useCallback(
    (now: number) => {
      if (isPresentRound) drawPresentBigWheel();
      else drawBubbleWheelStage(now);
    },
    [isPresentRound, drawPresentBigWheel, drawBubbleWheelStage]
  );

  // Configure HiDPI canvas dimensions (big wheel for Round 3, spacious bubble halo stage for Rounds 1 & 2)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = isPresentRound ? 520 : 540;
    const h = isPresentRound ? 520 : 440;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${w}px`;
    canvas.style.height = 'auto';
    canvas.style.aspectRatio = `${w} / ${h}`;
    drawFrame(performance.now());
  }, [drawFrame, isPresentRound, roundType, wheelMembers]);

  const stepAnimation = useCallback(
    (now: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;
      clockRef.current += dt;

      const activePool = isPresentRound ? poolRef.current : fullPoolRef.current;

      if (isHoldShufflingRef.current) {
        const elapsed = (now - holdStartRef.current) / 1000;
        setHoldElapsedSec(elapsed);
        const targetVel = Math.min(46, 22 + elapsed * 10);
        velocityRef.current += (targetVel - velocityRef.current) * (1 - Math.exp(-8 * dt));
        angleRef.current += velocityRef.current * dt;

        // Refresh jumping soap bubble numbers while shuffling
        if (!isPresentRound && activePool.length > 0 && now - lastShuffleTickRef.current >= 70) {
          lastShuffleTickRef.current = now;
          const idx = getCryptoRandomIndex(activePool.length);
          setRollingChitNo(activePool[idx].chitNo);
          bubblesRef.current.forEach((b, bIdx) => {
            if ((bIdx + Math.floor(now / 70)) % 3 === 0) {
              b.chitNo = activePool[getCryptoRandomIndex(activePool.length)].chitNo;
            }
          });
        }
      } else if (isSpinningRef.current) {
        const elapsedMs = now - spinStartTimeRef.current;
        const durationMs = Math.max(1500, spinDurationMsRef.current);
        const t = Math.min(1, elapsedMs / durationMs);
        spinProgressRef.current = t;

        // Smooth cubic-quartic deceleration to exact target angle
        const ease = 1 - Math.pow(1 - t, 3.4);
        const prevAngle = angleRef.current;
        angleRef.current =
          startAngleRef.current + (targetAngleRef.current - startAngleRef.current) * ease;
        velocityRef.current = Math.max(0, (angleRef.current - prevAngle) / Math.max(0.001, dt));

        // Update jumping soap bubble numbers while wheel spins
        if (!isPresentRound && activePool.length > 0 && now - lastShuffleTickRef.current >= 95) {
          lastShuffleTickRef.current = now;
          const pick = activePool[getCryptoRandomIndex(activePool.length)];
          setRollingChitNo(
            t >= 0.72 && chosenWinnerRef.current ? chosenWinnerRef.current.chitNo : pick.chitNo
          );
          if (t < 0.85) {
            bubblesRef.current.forEach((b, bIdx) => {
              if ((bIdx + Math.floor(now / 95)) % 4 === 0) {
                b.chitNo = activePool[getCryptoRandomIndex(activePool.length)].chitNo;
              }
            });
          }
        }

        if (t >= 1) {
          velocityRef.current = 0;
          isSpinningRef.current = false;
          flapperAngleRef.current = 0;
          setIsSpinning(false);
          setLiveRpm(0);

          const winner =
            chosenWinnerRef.current || activePool[getCryptoRandomIndex(activePool.length)];
          if (winner) {
            setRollingChitNo(winner.chitNo);
          }

          drawFrame(now);
          if (winner) {
            if (settleTimeoutRef.current !== null) window.clearTimeout(settleTimeoutRef.current);
            settleTimeoutRef.current = window.setTimeout(() => {
              spinProgressRef.current = 0;
              onSpinEnd(winner, spinMetaRef.current);
            }, isPresentRound ? 180 : 320);
          }
        }
      }

      // Peg kicks & audio ticks
      const sliceCount = isPresentRound ? Math.max(1, poolRef.current.length) : 24;
      const pegSlice = (Math.PI * 2) / sliceCount;
      let rel = (-Math.PI / 2 - angleRef.current) % (Math.PI * 2);
      if (rel < 0) rel += Math.PI * 2;
      const pegIdx = Math.floor(rel / pegSlice);
      if ((isSpinningRef.current || isHoldShufflingRef.current) && pegIdx !== lastPegIdxRef.current) {
        lastPegIdxRef.current = pegIdx;
        const speedNorm = Math.min(1, velocityRef.current / 36);
        flapperAngleRef.current = -(0.18 + speedNorm * 0.4);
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
      if (isSpinningRef.current || isHoldShufflingRef.current) {
        setLiveRpm(rpm);
      }

      drawFrame(now);

      // Keep gentle idle soap bubble drift running for Rounds 1 & 2, or active spin loop for Round 3
      if (!isPresentRound || isSpinningRef.current || isHoldShufflingRef.current) {
        rafRef.current = requestAnimationFrame(stepAnimation);
      } else {
        rafRef.current = null;
      }
    },
    [drawFrame, isPresentRound, onSpinEnd]
  );

  // Run continuous gentle soap-bubble drift in Rounds 1 & 2
  useEffect(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    lastTimeRef.current = 0;
    if (!isPresentRound) {
      rafRef.current = requestAnimationFrame(stepAnimation);
    } else {
      drawFrame(performance.now());
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPresentRound, stepAnimation, drawFrame]);

  const ensureLoopRunning = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    lastTimeRef.current = 0;
    rafRef.current = requestAnimationFrame(stepAnimation);
  }, [stepAnimation]);

  const startDeceleratingToRandomWinner = useCallback(
    (power01: number) => {
      const activePool = isPresentRound ? poolRef.current : fullPoolRef.current;
      if (activePool.length === 0) return;

      const winnerIdx = getCryptoRandomIndex(activePool.length);
      const winner = activePool[winnerIdx];
      chosenWinnerRef.current = winner;

      const clampedPower = Math.max(0.15, Math.min(1, power01));
      const durationMs = 3400 + clampedPower * 3200;
      const extraTurns = 6 + Math.round(clampedPower * 8);

      const currentAngle = angleRef.current;
      let targetAngle = currentAngle + extraTurns * Math.PI * 2;

      if (isPresentRound) {
        // Align exact winning wedge center under top flapper (-PI/2)
        const count = activePool.length;
        const slice = (Math.PI * 2) / count;
        const desiredMod =
          ((-Math.PI / 2 - (winnerIdx + 0.5) * slice) % (Math.PI * 2) + Math.PI * 2) %
          (Math.PI * 2);
        const curMod = ((currentAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const deltaMod = (desiredMod - curMod + Math.PI * 2) % (Math.PI * 2);
        targetAngle = currentAngle + extraTurns * Math.PI * 2 + deltaMod;
      }

      startAngleRef.current = currentAngle;
      targetAngleRef.current = targetAngle;
      spinStartTimeRef.current = performance.now();
      spinDurationMsRef.current = durationMs;
      spinProgressRef.current = 0;

      isSpinningRef.current = true;
      isHoldShufflingRef.current = false;

      const estInitialVel = (targetAngle - currentAngle) * 3.4 / (durationMs / 1000);
      spinMetaRef.current = {
        powerPercent: Math.round(clampedPower * 100),
        peakRpm: Math.round((estInitialVel * 60) / (Math.PI * 2)),
      };

      setIsSpinning(true);
      setIsHoldShuffling(false);
      soundEngine.playStrikeLaunch(clampedPower);
      ensureLoopRunning();
    },
    [ensureLoopRunning, isPresentRound]
  );

  // Hold-to-Shuffle handlers
  const handleHoldStart = () => {
    const activePool = isPresentRound ? poolRef.current : fullPoolRef.current;
    if (isSpinning || isRoundComplete || activePool.length === 0) return;
    isHoldShufflingRef.current = true;
    holdStartRef.current = performance.now();
    setHoldElapsedSec(0);
    setIsHoldShuffling(true);
    ensureLoopRunning();
  };

  const handleHoldRelease = () => {
    if (!isHoldShufflingRef.current) return;
    const heldSec = (performance.now() - holdStartRef.current) / 1000;
    const power01 = Math.min(1, Math.max(0.32, heldSec / 2.2));
    setHoldElapsedSec(0);
    startDeceleratingToRandomWinner(power01);
  };

  const handlePowerBarStrike = (power01: number) => {
    const activePool = isPresentRound ? poolRef.current : fullPoolRef.current;
    if (isSpinning || isHoldShuffling || isRoundComplete || activePool.length === 0) return;
    startDeceleratingToRandomWinner(power01);
  };

  const handleQuickSpin = () => {
    const activePool = isPresentRound ? poolRef.current : fullPoolRef.current;
    if (isSpinning || isHoldShuffling || isRoundComplete || activePool.length === 0) return;
    startDeceleratingToRandomWinner(0.68 + Math.random() * 0.22);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimeoutRef.current !== null) window.clearTimeout(settleTimeoutRef.current);
    };
  }, []);

  const activeCount = isPresentRound ? wheelMembers.length : eligiblePool.length;
  const disabled = isSpinning || isRoundComplete || activeCount === 0;

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 shadow-xs transition-colors ${
        isPresentRound
          ? 'bg-linear-to-br from-amber-50/70 via-white to-emerald-50/50 border-amber-300'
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
                ? `Big Present Wheel · Showing ${wheelMembers.length} of ${eligiblePool.length} Present Paid (Limit ${presentWheelLimit})`
                : `3D Soap Bubbles + Spinning Wheel · ${eligiblePool.length} Eligible Paid`}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            {roundTitle}
          </h2>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums">
          <div>
            <span className="text-slate-500">
              {isPresentRound ? 'On Big Wheel' : 'Eligible Pool'}
            </span>
            <div className="font-mono text-base font-bold text-slate-900">
              {activeCount}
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

      {/* Main Spinner Stage + Power Strike Bar */}
      <div className="flex flex-col lg:flex-row items-center justify-center gap-6">
        <div className="flex-1 flex flex-col items-center w-full">
          {/* Status strip above canvas */}
          <div className="flex items-center justify-between w-full max-w-[540px] mb-2 text-xs text-slate-500 tabular-nums">
            <span>
              {isHoldShuffling
                ? `Shuffling numbers… Hold released picks winner (${holdElapsedSec.toFixed(1)}s)`
                : isSpinning
                ? isPresentRound
                  ? 'Big wheel spinning…'
                  : `Bubbles jumping… Live No: ${rollingChitNo}`
                : isRoundComplete
                ? 'Round target completed'
                : isPresentRound
                ? `Big wheel loaded with ${wheelMembers.length} present numbers`
                : `3D soap bubbles ready · ${eligiblePool.length} paid numbers`}
            </span>
            <span className="font-mono font-semibold text-amber-700">
              {isSpinning || isHoldShuffling ? `${liveRpm} RPM` : 'Ready'}
            </span>
          </div>

          {/* Canvas: 3D Soap Bubbles + Wheel (Rounds 1 & 2) OR Big N-Slice Wheel (Round 3) */}
          <canvas
            ref={canvasRef}
            className="select-none rounded-2xl"
            aria-label={`${roundTitle} spinning wheel stage`}
          />

          {/* Action Buttons: Hold to Shuffle + Quick Spin + Delete Last Draw */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 w-full max-w-[540px]">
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
              className={`flex-1 min-w-[170px] py-3 px-4 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-2 select-none touch-none transition-all ${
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
                  ? `Release to Pick (${holdElapsedSec.toFixed(1)}s)`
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

            <button
              type="button"
              disabled={!lastWinner || isSpinning || isHoldShuffling}
              onClick={onDeleteLastDraw}
              title={
                lastWinner
                  ? `Undo and delete last drawn #${lastWinner.chitNo}`
                  : 'No draw to delete yet'
              }
              className="py-3 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed text-rose-800 font-display font-semibold text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap tabular-nums"
            >
              <Undo2 className="w-4 h-4 text-rose-700" />
              {lastWinner ? `Delete Last Draw (#${lastWinner.chitNo})` : 'Delete Last Draw'}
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

          {activeCount === 0 && !isRoundComplete && (
            <div className="mt-3 text-xs font-medium text-rose-700 flex items-center gap-1.5">
              <Gauge className="w-4 h-4" />
              No eligible paid members in this round&apos;s pool. Open Admin Panel to check or save updates.
            </div>
          )}
        </div>

        {/* Right: Effort-Based Power Strike Bar */}
        <div className="flex items-center justify-center w-full lg:w-auto">
          <PowerStrikeBar
            disabled={disabled || isHoldShuffling}
            memberCount={activeCount}
            currentRpm={liveRpm}
            onStrike={handlePowerBarStrike}
          />
        </div>
      </div>
    </div>
  );
};
