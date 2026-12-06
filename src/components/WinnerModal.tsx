import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Award, Check, Trash2, X } from 'lucide-react';
import type { ChitMember } from '../types/chit';
import type { SpinStats } from './SpinningWheel';
import { soundEngine } from '../utils/sound';

interface WinnerModalProps {
  winner: ChitMember | null;
  stats: SpinStats | null;
  roundNumber: number;
  onKeepAndClose: () => void;
  onRemoveAndClose: (memberId: string) => void;
}

export const WinnerModal: React.FC<WinnerModalProps> = ({
  winner,
  stats,
  roundNumber,
  onKeepAndClose,
  onRemoveAndClose,
}) => {
  useEffect(() => {
    if (!winner) return;
    soundEngine.playWinnerFanfare();

    // Multi-burst confetti celebration
    try {
      confetti({
        particleCount: 75,
        spread: 70,
        origin: { y: 0.58 },
        colors: ['#047857', '#F59E0B', '#0F172A', '#10B981', '#FBBF24'],
      });
      const timer = setTimeout(() => {
        confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.65 },
        });
        confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.65 },
        });
      }, 220);
      return () => clearTimeout(timer);
    } catch {
      // ignore confetti errors in headless mode
    }
  }, [winner]);

  if (!winner) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-dialog-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        {/* Top Accent Banner */}
        <div className="bg-emerald-800 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Award className="w-6 h-6 text-amber-300" />
            <div>
              <div className="text-xs text-emerald-200 font-medium">
                Draw Round #{roundNumber}
              </div>
              <h2 id="winner-dialog-title" className="font-display text-lg font-bold">
                Winning Chit Selected
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onKeepAndClose}
            className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-700/60 transition-colors"
            aria-label="Close winner announcement"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Winner Details */}
        <div className="p-6 text-center">
          <div className="text-xs font-medium text-slate-500 mb-1">Chit Number</div>
          <div className="font-mono text-5xl font-bold text-slate-900 tracking-tight tabular-nums">
            {winner.chitNo}
          </div>
          <div className="font-display text-xl font-semibold text-emerald-800 mt-2">
            {winner.name}
          </div>

          <div className="flex items-center justify-center gap-3 text-xs text-slate-500 mt-3 tabular-nums">
            <span>Status: Paid</span>
            {winner.amount && (
              <>
                <span aria-hidden="true">·</span>
                <span>{winner.amount}</span>
              </>
            )}
            {stats && (
              <>
                <span aria-hidden="true">·</span>
                <span>Strike {stats.powerPercent}% ({stats.peakRpm} RPM)</span>
              </>
            )}
          </div>

          {/* Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6">
            <button
              type="button"
              onClick={onKeepAndClose}
              className="py-2.5 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Check className="w-4 h-4 text-emerald-700" />
              Keep & Continue
            </button>
            <button
              type="button"
              onClick={() => onRemoveAndClose(winner.id)}
              className="py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              Remove from Wheel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
