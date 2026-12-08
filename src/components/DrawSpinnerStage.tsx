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

interface GroupedSoapBubble {
  orbitAngle: number;
  orbitRx: number;
  orbitRy: number;
  orbitSpeed: number;
  radius: number;
  jumpPhase: number;
  jumpSpeed: number;
  jumpHeight: number;
  spriteIdx: number;
  numbers: string[]; // Sequential slice of Paid RD numbers (e.g. 1..10) cycling in order!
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
const BUBBLE_HUES = [162, 196, 40, 275];

function createBubbleSprite(hue: number): HTMLCanvasElement {
  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 5;

  // Deep iridescent 3D soap-film gradient
  const grad = ctx.createRadialGradient(
    cx - r * 0.3,
    cy - r * 0.3,
    r * 0.06,
    cx,
    cy,
    r
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.45, `hsla(${hue}, 82%, 90%, 0.42)`);
  grad.addColorStop(0.78, `hsla(${(hue + 52) % 360}, 86%, 72%, 0.56)`);
  grad.addColorStop(0.93, `hsla(${(hue + 145) % 360}, 92%, 75%, 0.82)`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.96)');

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 2.6;
  ctx.strokeStyle = `hsla(${(hue + 120) % 360}, 88%, 64%, 0.88)`;
  ctx.stroke();

  // Inner bottom refraction crescent
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0.25 * Math.PI, 0.78 * Math.PI);
  ctx.strokeStyle = `hsla(${(hue + 200) % 360}, 90%, 82%, 0.55)`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Primary glossy specular highlight arc (top-left)
  ctx.save();
  ctx.translate(cx - r * 0.35, cy - r * 0.35);
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.3, r * 0.14, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.restore();

  // Secondary tiny bounce glint (bottom-right)
  ctx.beginPath();
  ctx.arc(cx + r * 0.38, cy + r * 0.38, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fill();

  return off;
}

function drawHighlightedBigSoapBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  label: string
) {
  ctx.save();
  ctx.shadowColor = 'rgba(16, 185, 129, 0.52)';
  ctx.shadowBlur = 28;

  const sphereGrad = ctx.createRadialGradient(
    x - r * 0.28,
    y - r * 0.28,
    r * 0.08,
    x,
    y,
    r
  );
  sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  sphereGrad.addColorStop(0.45, 'rgba(209, 250, 229, 0.82)');
  sphereGrad.addColorStop(0.78, 'rgba(16, 185, 129, 0.65)');
  sphereGrad.addColorStop(0.94, 'rgba(245, 158, 11, 0.92)');
  sphereGrad.addColorStop(1, 'rgba(255, 255, 255, 0.98)');

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = sphereGrad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.98)';
  ctx.stroke();

  ctx.save();
  ctx.translate(x - r * 0.34, y - r * 0.34);
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.28, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x + r * 0.38, y + r * 0.38, Math.max(2, r * 0.1), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fill();

  const fontSize = Math.max(20, Math.round(r * 0.45));
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#064E3B';
  ctx.fillText(label, x, y + 1);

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
  const bubbleSpritesRef = useRef<HTMLCanvasElement[] | null>(null);

  const wheelMembers = useMemo(() => eligiblePool, [eligiblePool]);
  const poolRef = useRef<ChitMember[]>(wheelMembers);
  poolRef.current = wheelMembers;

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
  const seqTickStepRef = useRef<number>(0);
  const lastSeqAdvanceRef = useRef<number>(0);

  // Max 40 large 3D soap bubbles flanking the big spinning wheel
  const bubblesRef = useRef<GroupedSoapBubble[]>([]);

  const [isSpinning, setIsSpinning] = useState(false);
  const [isHoldShuffling, setIsHoldShuffling] = useState(false);
  const [holdElapsedSec, setHoldElapsedSec] = useState(0);
  const [liveRpm, setLiveRpm] = useState(0);
  const [rollingChitNo, setRollingChitNo] = useState<string>(
    () => wheelMembers[0]?.chitNo || '—'
  );

  useEffect(() => {
    if (!bubbleSpritesRef.current) {
      bubbleSpritesRef.current = BUBBLE_HUES.map((h) => createBubbleSprite(h));
    }
  }, []);

  // Partition ALL Paid members into up to 40 sequential groups arranged 360° AROUND the spinning wheel
  const initGroupedBubbles = useCallback((pool: ChitMember[]) => {
    const total = pool.length;
    if (total === 0) {
      bubblesRef.current = [];
      return;
    }

    const bubbleCount = Math.min(40, total);
    const innerCount = Math.ceil(bubbleCount / 2);
    const outerCount = bubbleCount - innerCount;

    const list: GroupedSoapBubble[] = [];
    for (let b = 0; b < bubbleCount; b++) {
      const startIdx = Math.floor((b * total) / bubbleCount);
      const endIdx = Math.floor(((b + 1) * total) / bubbleCount);
      const numbers: string[] = [];
      for (let k = startIdx; k < endIdx; k++) {
        numbers.push(pool[k].chitNo);
      }
      if (numbers.length === 0) numbers.push(pool[b % total].chitNo);

      const isInner = b < innerCount;
      const ringIdx = isInner ? b : b - innerCount;
      const ringTotal = isInner ? innerCount : Math.max(1, outerCount);
      const angleOffset = isInner ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / ringTotal;
      const orbitAngle = angleOffset + (ringIdx / ringTotal) * Math.PI * 2;

      list.push({
        orbitAngle,
        orbitRx: isInner ? 214 : 264,
        orbitRy: isInner ? 214 : 264,
        orbitSpeed: isInner ? 0.14 : -0.1,
        radius: bubbleCount <= 20 ? 23 : 20,
        jumpPhase: (b * 0.65) % (Math.PI * 2),
        jumpSpeed: 4.5 + (b % 4) * 0.9,
        jumpHeight: 12 + (b % 3) * 4,
        spriteIdx: b % BUBBLE_HUES.length,
        numbers,
      });
    }

    bubblesRef.current = list;
  }, []);

  useEffect(() => {
    if (!isPresentRound) {
      initGroupedBubbles(eligiblePool);
    } else {
      bubblesRef.current = [];
    }
    if (!isSpinningRef.current && !isHoldShufflingRef.current) {
      setRollingChitNo(wheelMembers[0]?.chitNo || '—');
    }
  }, [eligiblePool, wheelMembers, initGroupedBubbles, isPresentRound, roundType]);

  // Draw Round 1 & 2 Stage: BIG Spinning Wheel (small numbers) + 40 3D Soap Bubbles encircling 360° around the wheel
  const drawBubbleWheelStage = useCallback((now: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    const cx = width / 2;
    const cy = height / 2;
    const outerRadius = 174;
    const wheelRadius = outerRadius - 11;
    const pool = poolRef.current;
    const t = clockRef.current;
    const sprites = bubbleSpritesRef.current;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Soft atmospheric spotlight behind big wheel & bubbles
    const bgGlow = ctx.createRadialGradient(cx, cy, 45, cx, cy, 300);
    bgGlow.addColorStop(0, 'rgba(16, 185, 129, 0.10)');
    bgGlow.addColorStop(0.6, 'rgba(14, 165, 233, 0.05)');
    bgGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, width, height);

    // 1) Draw BIG Central Spinning Wheel (ONLY very small numbers visible on wheel)
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius + 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5;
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
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const sampleMember =
        pool.length > 0
          ? pool[(i * Math.max(1, Math.floor(pool.length / wedges))) % pool.length]
          : null;
      const wedgeNum = sampleMember ? sampleMember.chitNo : String(i + 1);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.fillStyle = bgColor === '#F8FAFC' ? '#0F172A' : '#FFFFFF';
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(wedgeNum, wheelRadius - 9, 0);
      ctx.restore();
    }

    // Gloss sheen on wheel
    const grad = ctx.createRadialGradient(cx, cy, wheelRadius * 0.12, cx, cy, wheelRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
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
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
    }

    // Center hub
    const hubR = 32;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = '#047857';
    ctx.fill();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PAID POOL', cx, cy - 6);
    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(`${pool.length}`, cx, cy + 8);

    // Top spring flapper
    ctx.save();
    ctx.translate(cx, cy - outerRadius + 3);
    ctx.rotate(flapperAngleRef.current);
    ctx.beginPath();
    ctx.moveTo(-10, -9);
    ctx.lineTo(10, -9);
    ctx.lineTo(3, 18);
    ctx.lineTo(0, 24);
    ctx.lineTo(-3, 18);
    ctx.closePath();
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    // 2) Draw 40 Large 3D Soap Bubbles in full 360° orbit AROUND the spinning wheel
    const activeMotion = isSpinningRef.current || isHoldShufflingRef.current;
    const speedIntensity = activeMotion ? Math.max(0.65, Math.min(1.5, velocityRef.current / 20)) : 0.2;
    const stepInterval = activeMotion ? 115 : 800;

    if (now - lastSeqAdvanceRef.current >= stepInterval) {
      lastSeqAdvanceRef.current = now;
      seqTickStepRef.current += 1;
    }

    const bubbles = bubblesRef.current;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const theta = b.orbitAngle + t * b.orbitSpeed * (activeMotion ? 3.2 : 0.65);
      const radialHop = activeMotion
        ? Math.abs(Math.sin(t * b.jumpSpeed + b.jumpPhase)) * b.jumpHeight * speedIntensity
        : Math.sin(t * 1.7 + b.jumpPhase) * 3.5;

      const rx = b.orbitRx + radialHop * 0.65;
      const ry = b.orbitRy + radialHop * 0.65;
      const verticalHop = activeMotion
        ? Math.abs(Math.sin(t * b.jumpSpeed + b.jumpPhase)) * (b.jumpHeight * 0.5)
        : Math.sin(t * 1.6 + b.jumpPhase) * 2.5;

      const bx = Math.max(b.radius + 6, Math.min(width - b.radius - 6, cx + Math.cos(theta) * rx));
      const by = Math.max(
        b.radius + 6,
        Math.min(height - b.radius - 6, cy + Math.sin(theta) * ry - verticalHop)
      );

      if (sprites && sprites[b.spriteIdx]) {
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
        ctx.shadowBlur = 7;
        ctx.shadowOffsetY = 3;
        ctx.drawImage(
          sprites[b.spriteIdx],
          bx - b.radius,
          by - b.radius,
          b.radius * 2,
          b.radius * 2
        );
        ctx.restore();
      }

      // Display sequential number in order inside this bubble (1 -> 2 -> 3...)
      const activeNumber = b.numbers[seqTickStepRef.current % b.numbers.length];
      ctx.font = `800 ${b.radius >= 21 ? 10.5 : 9.5}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#0F172A';
      ctx.fillText(activeNumber, bx, by + 0.5);
    }

    // 3) When the result is close, grow the chosen winning 3D soap bubble BIG!
    const progress = spinProgressRef.current;
    if (isSpinningRef.current && chosenWinnerRef.current && progress >= 0.54) {
      const growT = Math.min(1, (progress - 0.54) / 0.36);
      const easeOutBack =
        growT < 1
          ? 1 + 2.1 * Math.pow(growT - 1, 3) + 1.1 * Math.pow(growT - 1, 2)
          : 1;
      const bigR = Math.max(18, Math.min(76, 18 + 54 * easeOutBack));
      const floatLift = Math.sin(t * 6 + now * 0.001) * 3;
      drawHighlightedBigSoapBubble(
        ctx,
        cx,
        cy - 4 + floatLift,
        bigR,
        chosenWinnerRef.current.chitNo
      );
    }

    ctx.restore();
  }, []);

  // Draw Round 3 Stage: BIG Dedicated Present-Members Wheel showing 1..N numbers
  const drawPresentBigWheel = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = canvas.width / dpr;
    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = size / 2 - 14;
    const wheelRadius = outerRadius - 12;
    const members = poolRef.current;
    const count = Math.max(1, members.length);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.2)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.restore();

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
      ctx.lineWidth = count > 40 ? 0.9 : 1.4;
      ctx.stroke();

      if (members[i]) {
        const isLightSlice = fill === '#FEF3C7';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + slice / 2);
        ctx.fillStyle = isLightSlice ? '#0F172A' : '#FFFFFF';
        const fontSize =
          count <= 12 ? 18 : count <= 22 ? 15 : count <= 36 ? 12 : count <= 55 ? 10 : 8.5;
        ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(members[i].chitNo, wheelRadius - 14, 0);
        ctx.restore();
      }
    }

    const grad = ctx.createRadialGradient(cx, cy, wheelRadius * 0.12, cx, cy, wheelRadius);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    for (let i = 0; i < count; i++) {
      const pAngle = angle + i * slice;
      const px = cx + Math.cos(pAngle) * (wheelRadius + 6);
      const py = cy + Math.sin(pAngle) * (wheelRadius + 6);
      ctx.beginPath();
      ctx.arc(px, py, count > 45 ? 2.5 : 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
    }

    const hubR = 40;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = '#B45309';
    ctx.fill();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PRESENT', cx, cy - 7);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(`1 to ${presentWheelLimit}`, cx, cy + 9);

    ctx.save();
    ctx.translate(cx, cy - outerRadius + 3);
    ctx.rotate(flapperAngleRef.current);
    ctx.beginPath();
    ctx.moveTo(-13, -11);
    ctx.lineTo(13, -11);
    ctx.lineTo(3.5, 24);
    ctx.lineTo(0, 31);
    ctx.lineTo(-3.5, 24);
    ctx.closePath();
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [presentWheelLimit]);

  const drawFrame = useCallback(
    (now: number) => {
      if (isPresentRound) drawPresentBigWheel();
      else drawBubbleWheelStage(now);
    },
    [isPresentRound, drawPresentBigWheel, drawBubbleWheelStage]
  );

  // Configure HiDPI canvas for BIGGER full-circle wheel + 360° surrounding bubbles (entire view visible)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = isPresentRound ? 600 : 640;
    const h = isPresentRound ? 600 : 620;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.aspectRatio = `${w} / ${h}`;
    drawFrame(performance.now());
  }, [drawFrame, isPresentRound, roundType, wheelMembers]);

  const stepAnimation = useCallback(
    (now: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;
      clockRef.current += dt;

      const activePool = poolRef.current;

      if (isHoldShufflingRef.current) {
        const elapsed = (now - holdStartRef.current) / 1000;
        setHoldElapsedSec(elapsed);
        const targetVel = Math.min(46, 22 + elapsed * 10);
        velocityRef.current += (targetVel - velocityRef.current) * (1 - Math.exp(-8 * dt));
        angleRef.current += velocityRef.current * dt;

        if (!isPresentRound && activePool.length > 0 && now - lastShuffleTickRef.current >= 70) {
          lastShuffleTickRef.current = now;
          const idx = getCryptoRandomIndex(activePool.length);
          setRollingChitNo(activePool[idx].chitNo);
        }
      } else if (isSpinningRef.current) {
        const elapsedMs = now - spinStartTimeRef.current;
        const durationMs = Math.max(1500, spinDurationMsRef.current);
        const t = Math.min(1, elapsedMs / durationMs);
        spinProgressRef.current = t;

        const ease = 1 - Math.pow(1 - t, 3.4);
        const prevAngle = angleRef.current;
        angleRef.current =
          startAngleRef.current + (targetAngleRef.current - startAngleRef.current) * ease;
        velocityRef.current = Math.max(0, (angleRef.current - prevAngle) / Math.max(0.001, dt));

        if (!isPresentRound && activePool.length > 0 && now - lastShuffleTickRef.current >= 90) {
          lastShuffleTickRef.current = now;
          const pick = activePool[getCryptoRandomIndex(activePool.length)];
          setRollingChitNo(
            t >= 0.72 && chosenWinnerRef.current ? chosenWinnerRef.current.chitNo : pick.chitNo
          );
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

      if (!isPresentRound || isSpinningRef.current || isHoldShufflingRef.current) {
        rafRef.current = requestAnimationFrame(stepAnimation);
      } else {
        rafRef.current = null;
      }
    },
    [drawFrame, isPresentRound, onSpinEnd]
  );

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
      const activePool = poolRef.current;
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

      const estInitialVel = ((targetAngle - currentAngle) * 3.4) / (durationMs / 1000);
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

  const handleHoldStart = () => {
    if (isSpinning || isRoundComplete || wheelMembers.length === 0) return;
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
    if (isSpinning || isHoldShuffling || isRoundComplete || wheelMembers.length === 0) return;
    startDeceleratingToRandomWinner(power01);
  };

  const handleQuickSpin = () => {
    if (isSpinning || isHoldShuffling || isRoundComplete || wheelMembers.length === 0) return;
    startDeceleratingToRandomWinner(0.68 + Math.random() * 0.22);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimeoutRef.current !== null) window.clearTimeout(settleTimeoutRef.current);
    };
  }, []);

  const activeCount = wheelMembers.length;
  const bubbleCountDisplay = Math.min(40, activeCount);
  const perBubbleApprox = bubbleCountDisplay > 0 ? Math.ceil(activeCount / bubbleCountDisplay) : 0;
  const disabled = isSpinning || isRoundComplete || activeCount === 0;

  return (
    <div
      className={`rounded-2xl border p-3 sm:p-4 shadow-xs transition-colors flex flex-col lg:h-full lg:min-h-0 ${
        isPresentRound
          ? 'bg-linear-to-br from-amber-50/70 via-white to-emerald-50/50 border-amber-300'
          : 'bg-linear-to-br from-slate-50/60 via-white to-emerald-50/30 border-slate-200'
      }`}
    >
      {/* Compact Round Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200/80 shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
            {roundTitle}
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            {isPresentRound
              ? `Big Wheel · Numbers 1 to ${presentWheelLimit} (${activeCount} left)`
              : `${bubbleCountDisplay} 3D Bubbles · Cycling ${activeCount} Paid RD Nos (${perBubbleApprox}/bubble in order)`}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span>
            <span className="text-slate-500">Paid Pool: </span>
            <strong className="font-mono text-slate-900">{activeCount}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span>
            <span className="text-slate-500">Progress: </span>
            <strong className="font-mono text-emerald-700">
              {roundWinnersCount}/{roundTarget}
            </strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="font-mono font-semibold text-amber-700">
            {isSpinning || isHoldShuffling ? `${liveRpm} RPM` : isPresentRound ? 'Ready' : `Live: ${rollingChitNo}`}
          </span>
        </div>
      </div>

      {/* Main Stage Row (Big Full-Circle Wheel + 360° Surrounding Bubbles, entire view visible) */}
      <div className="flex flex-col lg:flex-row items-center justify-center gap-6 py-1">
        <div className="flex-1 flex flex-col items-center justify-center w-full">
          <div className="w-full flex items-center justify-center">
            <canvas
              ref={canvasRef}
              className={`select-none rounded-2xl w-full h-auto ${
                isPresentRound ? 'max-w-[580px]' : 'max-w-[640px]'
              }`}
              aria-label={`${roundTitle} spinning wheel stage`}
            />
          </div>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-2 w-full max-w-[620px] shrink-0">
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
              className={`flex-1 min-w-[155px] py-2.5 px-4 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 select-none touch-none transition-all ${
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
                  ? `Release (${holdElapsedSec.toFixed(1)}s)`
                  : isSpinning
                  ? 'Picking Winner...'
                  : 'Hold to Shuffle'}
              </span>
            </button>

            <button
              type="button"
              disabled={disabled || isHoldShuffling}
              onClick={handleQuickSpin}
              className="py-2.5 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 font-display font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-emerald-700" />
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
              className="py-2.5 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed text-rose-800 font-display font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap tabular-nums"
            >
              <Undo2 className="w-3.5 h-3.5 text-rose-700" />
              {lastWinner ? `Delete Last Draw (#${lastWinner.chitNo})` : 'Delete Last Draw'}
            </button>

            {isRoundComplete && nextRoundLabel && onNextRound && (
              <button
                type="button"
                onClick={onNextRound}
                className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                Next: {nextRoundLabel} →
              </button>
            )}
          </div>

          {activeCount === 0 && !isRoundComplete && (
            <div className="mt-1.5 text-xs font-medium text-rose-700 flex items-center gap-1.5 shrink-0">
              <Gauge className="w-3.5 h-3.5" />
              No eligible paid numbers left in this round. Open Admin Panel to update.
            </div>
          )}
        </div>

        {/* Right: Compact Effort-Based Power Strike Bar */}
        <div className="flex items-center justify-center w-full lg:w-auto shrink-0">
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
