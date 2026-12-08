import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Award } from 'lucide-react';
import type { DrawWinner } from '../types/chit';
import { soundEngine } from '../utils/sound';

interface WinnerModalProps {
  winnerRecord: DrawWinner | null;
  onRemoveAndContinue: (chitMemberId: string) => void;
  winnerMemberId: string | null;
}

export const WinnerModal: React.FC<WinnerModalProps> = ({
  winnerRecord,
  winnerMemberId,
  onRemoveAndContinue,
}) => {
  useEffect(() => {
    if (!winnerRecord) return;
    soundEngine.playWinnerFanfare();

    try {
      confetti({
        particleCount: 120,
        spread: 85,
        origin: { y: 0.55 },
        colors: ['#10B981', '#F59E0B', '#FFFFFF', '#047857', '#FBBF24'],
      });
      const t1 = setTimeout(() => {
        confetti({
          particleCount: 70,
          angle: 60,
          spread: 60,
          origin: { x: 0.08, y: 0.65 },
        });
        confetti({
          particleCount: 70,
          angle: 120,
          spread: 60,
          origin: { x: 0.92, y: 0.65 },
        });
      }, 240);
      return () => clearTimeout(t1);
    } catch {
      // ignore confetti errors
    }
  }, [winnerRecord]);

  return (
    <AnimatePresence>
      {winnerRecord && winnerMemberId && (
        <motion.div
          key={winnerRecord.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 backdrop-blur-md p-4 sm:p-8 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="winner-dialog-title"
        >
          {/* Big Screen Theater Container */}
          <motion.div
            initial={{ scale: 0.88, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative max-w-4xl w-full rounded-3xl border border-emerald-500/35 bg-linear-to-b from-slate-900 via-slate-900 to-emerald-950 text-white shadow-2xl overflow-hidden"
          >
            {/* Spotlight Glow */}
            <div
              className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[340px] rounded-full opacity-40 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(16,185,129,0.7) 0%, rgba(245,158,11,0.3) 55%, transparent 100%)',
              }}
            />

            {/* Top Info Strip */}
            <div className="relative flex flex-wrap items-center justify-between gap-2 px-6 sm:px-10 py-5 border-b border-white/10">
              <div className="flex items-center gap-3">
                <Award className="w-6 h-6 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-emerald-300">
                    Panasuna Chit Funds · {winnerRecord.monthLabel}
                  </div>
                  <h2 id="winner-dialog-title" className="font-display text-base sm:text-lg font-bold text-white">
                    {winnerRecord.prizeCategoryLabel}
                  </h2>
                </div>
              </div>
              <div className="font-mono text-xs sm:text-sm font-semibold text-amber-300 tabular-nums">
                {winnerRecord.roundResult}
              </div>
            </div>

            {/* Big Projector-Ready Winner Stage */}
            <div className="relative px-6 sm:px-12 py-10 sm:py-14 text-center flex flex-col items-center">
              {/* RD / Chit Number popping big from small */}
              <div className="text-xs sm:text-sm font-semibold text-amber-300 tracking-wide mb-2">
                Chit / RD Number
              </div>
              <motion.div
                initial={{ scale: 0.08, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 230,
                  damping: 14,
                  mass: 0.9,
                  delay: 0.08,
                }}
                className="font-mono font-extrabold text-6xl sm:text-8xl md:text-9xl text-amber-400 tracking-tight tabular-nums leading-none drop-shadow-[0_12px_35px_rgba(245,158,11,0.35)]"
              >
                {winnerRecord.chitNo}
              </motion.div>

              {/* Very Large Member Name Display */}
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.24, duration: 0.32 }}
                className="mt-6 w-full"
              >
                <div className="text-xs sm:text-sm font-medium text-emerald-300 mb-1">
                  Winner Name
                </div>
                <div className="font-display text-4xl sm:text-6xl md:text-7xl font-extrabold text-white tracking-tight text-balance leading-tight">
                  {winnerRecord.name}
                </div>
              </motion.div>

              {/* Category, Month & Status Metadata */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.36, duration: 0.25 }}
                className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm text-slate-300 mt-6 tabular-nums"
              >
                <span className="font-semibold text-emerald-300">
                  {winnerRecord.prizeCategoryLabel}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Month: {winnerRecord.monthLabel}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>{winnerRecord.present ? 'Present' : 'Not Present'}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Paid Verified</span>
              </motion.div>

              {/* Single Mandatory Button: Remove & Continue */}
              <div className="mt-10 w-full max-w-sm">
                <button
                  type="button"
                  onClick={() => onRemoveAndContinue(winnerMemberId)}
                  className="w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-base sm:text-lg inline-flex items-center justify-center gap-2.5 transition-colors shadow-xl whitespace-nowrap"
                >
                  <span>Remove &amp; Continue</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
