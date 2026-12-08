import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { DrawSpinnerStage, type SpinResultStats } from './components/DrawSpinnerStage';
import { ExcelUploadModal } from './components/ExcelUploadModal';
import { MemberBubbleGrid } from './components/MemberBubbleGrid';
import { PanasunaLogo } from './components/PanasunaLogo';
import { WinnerModal } from './components/WinnerModal';
import { DEFAULT_CONFIG, DEFAULT_MEMBERS, DEFAULT_ROUND_TARGETS } from './data/defaultMembers';
import type {
  ChitConfig,
  ChitMember,
  DrawRoundType,
  DrawWinner,
  MonthlyLotData,
  RoundTargets,
} from './types/chit';
import { getRoundSummaryCounts } from './utils/excelParser';
import { soundEngine } from './utils/sound';

const LOTS_STORAGE_KEY = 'panasuna_monthly_lots_v1';
const CONFIG_STORAGE_KEY = 'panasuna_config_v4';
const ACTIVE_MONTH_KEY = 'panasuna_active_month_v1';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMonthLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split('-');
  const idx = Number(mo) - 1;
  return idx >= 0 && idx < 12 ? `${MONTH_NAMES[idx]} ${yr}` : monthKey;
}

function getInitialMonthKey(): string {
  try {
    const saved = localStorage.getItem(ACTIVE_MONTH_KEY);
    if (saved && /^\d{4}-\d{2}$/.test(saved)) return saved;
  } catch {
    // ignore
  }
  const now = new Date();
  const yr = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  return `${yr}-${mo}`;
}

function createEmptyLot(monthKey: string): MonthlyLotData {
  return {
    monthKey,
    members: DEFAULT_MEMBERS,
    winners: [],
    roundTargets: { ...DEFAULT_ROUND_TARGETS },
    sourceFileName: '1,400 Member Batch',
  };
}

function loadLotsFromStorage(initialMonthKey: string): Record<string, MonthlyLotData> {
  try {
    const raw = localStorage.getItem(LOTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, MonthlyLotData>;
      if (parsed && typeof parsed === 'object') {
        if (!parsed[initialMonthKey]) {
          parsed[initialMonthKey] = createEmptyLot(initialMonthKey);
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return { [initialMonthKey]: createEmptyLot(initialMonthKey) };
}

function loadConfigFromStorage(): ChitConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ChitConfig;
  } catch {
    // ignore
  }
  return DEFAULT_CONFIG;
}

const ROUND_META: Record<DrawRoundType, { title: string; shortLabel: string }> = {
  prize: { title: 'Prize Winner', shortLabel: '1. Prize Winner' },
  consolation_non_comers: {
    title: 'Consolation Prize — Non-Comers',
    shortLabel: '2. Consolation — Non-Comers',
  },
  consolation_present: {
    title: 'Consolation Prize — Present Members',
    shortLabel: '3. Consolation — Present (Max 75)',
  },
};

export default function App() {
  const [activeMonthKey, setActiveMonthKey] = useState<string>(() => getInitialMonthKey());
  const [lotsByMonth, setLotsByMonth] = useState<Record<string, MonthlyLotData>>(() =>
    loadLotsFromStorage(getInitialMonthKey())
  );
  const [config, setConfig] = useState<ChitConfig>(() => loadConfigFromStorage());
  const [activeRound, setActiveRound] = useState<DrawRoundType>('prize');

  // Background batch allotment progress state
  const [allotmentProgress, setAllotmentProgress] = useState<{
    processed: number;
    total: number;
    fileName: string;
  } | null>(null);
  const batchTimerRef = useRef<number | null>(null);

  // Modal & auth state
  const [activeWinnerModal, setActiveWinnerModal] = useState<{
    record: DrawWinner;
    memberId: string;
  } | null>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);

  const currentLot = useMemo<MonthlyLotData>(() => {
    return lotsByMonth[activeMonthKey] || createEmptyLot(activeMonthKey);
  }, [lotsByMonth, activeMonthKey]);

  const monthLabel = useMemo(() => formatMonthLabel(activeMonthKey), [activeMonthKey]);

  const updateCurrentLot = useCallback(
    (updater: (lot: MonthlyLotData) => MonthlyLotData) => {
      setLotsByMonth((prev) => {
        const existing = prev[activeMonthKey] || createEmptyLot(activeMonthKey);
        return {
          ...prev,
          [activeMonthKey]: updater(existing),
        };
      });
    },
    [activeMonthKey]
  );

  // Sync sound engine
  useEffect(() => {
    soundEngine.setEnabled(config.soundEnabled);
  }, [config.soundEnabled]);

  // Persist monthly lots & config cleanly
  useEffect(() => {
    try {
      localStorage.setItem(LOTS_STORAGE_KEY, JSON.stringify(lotsByMonth));
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
      localStorage.setItem(ACTIVE_MONTH_KEY, activeMonthKey);
    } catch {
      // ignore storage quota errors
    }
  }, [lotsByMonth, config, activeMonthKey]);

  // Pre-indexed cached pools for instant O(1) draw start on 1,400+ records
  const indexedPools = useMemo(() => {
    const members = currentLot.members;
    const paidAll: ChitMember[] = [];
    const paidEligible: ChitMember[] = [];
    const nonComersEligible: ChitMember[] = [];
    const presentEligible: ChitMember[] = [];

    let notPaidCount = 0;
    let presentCount = 0;
    let notPresentCount = 0;

    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (m.present) presentCount++;
      else notPresentCount++;

      if (m.paid) {
        paidAll.push(m);
        if (!m.excludedManually) {
          paidEligible.push(m);
          if (m.present) presentEligible.push(m);
          else nonComersEligible.push(m);
        }
      } else {
        notPaidCount++;
      }
    }

    return {
      paidEligible,
      nonComersEligible,
      presentEligible,
      counts: {
        all: members.length,
        paid: paidAll.length,
        notPaid: notPaidCount,
        present: presentCount,
        notPresent: notPresentCount,
      },
    };
  }, [currentLot.members]);

  const summaryCounts = useMemo(
    () => getRoundSummaryCounts(currentLot.winners, currentLot.roundTargets),
    [currentLot.winners, currentLot.roundTargets]
  );

  const activeRoundPool = useMemo(() => {
    if (activeRound === 'prize') return indexedPools.paidEligible;
    if (activeRound === 'consolation_non_comers') return indexedPools.nonComersEligible;
    return indexedPools.presentEligible;
  }, [activeRound, indexedPools]);

  const activeRoundWinnersCount = useMemo(() => {
    if (activeRound === 'prize') return summaryCounts.prizeCount;
    if (activeRound === 'consolation_non_comers') return summaryCounts.nonComerCount;
    return summaryCounts.presentCount;
  }, [activeRound, summaryCounts]);

  const activeRoundTarget = currentLot.roundTargets[activeRound];
  const isActiveRoundComplete =
    activeRoundTarget > 0 && activeRoundWinnersCount >= activeRoundTarget;

  const handleSpinEnd = useCallback(
    (winner: ChitMember, stats: SpinResultStats) => {
      const nextRoundPos = activeRoundWinnersCount + 1;
      const target = currentLot.roundTargets[activeRound];
      const categoryLabel = ROUND_META[activeRound].title;

      const record: DrawWinner = {
        id: `${winner.id}-${Date.now()}`,
        chitNo: winner.chitNo,
        name: winner.name,
        paid: winner.paid,
        present: winner.present,
        prizeCategory: activeRound,
        prizeCategoryLabel: categoryLabel,
        roundResult: `Winner #${nextRoundPos} of ${target}`,
        monthKey: activeMonthKey,
        monthLabel,
        amount: winner.amount,
        powerPercent: stats.powerPercent,
        peakRpm: stats.peakRpm,
        timestamp: new Date().toISOString(),
        roundNumber: currentLot.winners.length + 1,
      };

      updateCurrentLot((lot) => ({
        ...lot,
        winners: [record, ...lot.winners],
      }));

      setActiveWinnerModal({ record, memberId: winner.id });
    },
    [
      activeMonthKey,
      activeRound,
      activeRoundWinnersCount,
      currentLot.roundTargets,
      currentLot.winners.length,
      monthLabel,
      updateCurrentLot,
    ]
  );

  // Single-button flow: Remove & Continue
  const handleRemoveAndContinue = useCallback(
    (memberId: string) => {
      updateCurrentLot((lot) => ({
        ...lot,
        members: lot.members.map((m) =>
          m.id === memberId ? { ...m, excludedManually: true } : m
        ),
      }));
      setActiveWinnerModal(null);
    },
    [updateCurrentLot]
  );

  // Non-blocking background batch number allotment for 1,400+ records
  const handleBackgroundBatchImport = useCallback(
    (importedMembers: ChitMember[], fileName: string) => {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
      }

      const total = importedMembers.length;
      if (total <= 250) {
        updateCurrentLot((lot) => ({
          ...lot,
          members: importedMembers,
          sourceFileName: fileName,
        }));
        setAllotmentProgress(null);
        return;
      }

      const CHUNK_SIZE = 200;
      let cursor = 0;
      const accumulated: ChitMember[] = [];

      setAllotmentProgress({ processed: 0, total, fileName });

      const processNextChunk = () => {
        const end = Math.min(cursor + CHUNK_SIZE, total);
        for (let i = cursor; i < end; i++) {
          accumulated.push(importedMembers[i]);
        }
        cursor = end;

        setAllotmentProgress({ processed: cursor, total, fileName });

        if (cursor < total) {
          batchTimerRef.current = window.setTimeout(processNextChunk, 24);
        } else {
          updateCurrentLot((lot) => ({
            ...lot,
            members: accumulated,
            sourceFileName: fileName,
          }));
          batchTimerRef.current = window.setTimeout(() => {
            setAllotmentProgress(null);
          }, 900);
        }
      };

      batchTimerRef.current = window.setTimeout(processNextChunk, 20);
    },
    [updateCurrentLot]
  );

  useEffect(() => {
    return () => {
      if (batchTimerRef.current !== null) window.clearTimeout(batchTimerRef.current);
    };
  }, []);

  const handleTogglePaid = (memberId: string) => {
    updateCurrentLot((lot) => ({
      ...lot,
      members: lot.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              paid: !m.paid,
              rawStatus: !m.paid ? 'Paid' : 'Not Paid',
              excludedManually: false,
            }
          : m
      ),
    }));
  };

  const handleTogglePresent = (memberId: string) => {
    updateCurrentLot((lot) => ({
      ...lot,
      members: lot.members.map((m) =>
        m.id === memberId ? { ...m, present: !m.present } : m
      ),
    }));
  };

  const handleBulkMarkPresent = (chitNumbers: string[]) => {
    const targetSet = new Set(chitNumbers.map((n) => n.toLowerCase()));
    updateCurrentLot((lot) => ({
      ...lot,
      members: lot.members.map((m) =>
        targetSet.has(m.chitNo.toLowerCase()) ? { ...m, present: true } : m
      ),
    }));
  };

  const handleAddMember = (chitNo: string, name: string, paid: boolean, present: boolean) => {
    const newMember: ChitMember = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chitNo,
      name,
      paid,
      present,
      rawStatus: paid ? 'Paid' : 'Not Paid',
      excludedManually: false,
    };
    updateCurrentLot((lot) => ({
      ...lot,
      members: [newMember, ...lot.members],
    }));
  };

  const handleDeleteMember = (memberId: string) => {
    updateCurrentLot((lot) => ({
      ...lot,
      members: lot.members.filter((m) => m.id !== memberId),
    }));
  };

  const handleUpdateRoundTargets = (nextTargets: RoundTargets) => {
    updateCurrentLot((lot) => ({
      ...lot,
      roundTargets: {
        prize: Math.max(1, nextTargets.prize),
        consolation_non_comers: Math.max(0, nextTargets.consolation_non_comers),
        consolation_present: Math.min(75, Math.max(0, nextTargets.consolation_present)),
      },
    }));
  };

  const handleResetToSample = () => {
    updateCurrentLot((lot) => ({
      ...lot,
      members: DEFAULT_MEMBERS,
      sourceFileName: '1,400 Member Batch',
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
      {/* Top Bar Contract: 3 Clean Zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#draw-stage"
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {config.companyTitle}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#draw-stage"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Draw Stage
            </a>
            <a
              href="#member-bubbles"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Number Bubbles
            </a>
            <a
              href="#winners-board"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Winners
            </a>
          </nav>

          {/* Zone 3: Sound Toggle */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() =>
                setConfig((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              aria-label={config.soundEnabled ? 'Mute sound' : 'Enable sound'}
            >
              {config.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                  Sound On
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                  Muted
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Non-Blocking Background Allotment Progress Banner */}
      {allotmentProgress && (
        <div className="bg-emerald-900 text-white border-b border-emerald-800">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-medium tabular-nums">
              <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
              <span>
                Allotting numbers… {allotmentProgress.processed.toLocaleString()}/
                {allotmentProgress.total.toLocaleString()} completed ({allotmentProgress.fileName})
              </span>
            </div>
            <div className="w-48 h-2 bg-emerald-950 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{
                  width: `${Math.round(
                    (allotmentProgress.processed / Math.max(1, allotmentProgress.total)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Public Draw Workspace (Clean, Read-Only Config) */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Draw Header & 3-Round Selector (Read-Only Progress) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {config.chitGroupName}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                <span className="font-semibold text-slate-700">{monthLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-emerald-700">
                  {indexedPools.paidEligible.length} Paid Eligible
                </span>
                <span aria-hidden="true">·</span>
                <span>{indexedPools.counts.all} Total Numbers</span>
              </div>
            </div>

            <div className="text-xs text-slate-500 tabular-nums">
              <span>Prize winners: <strong className="text-slate-900">{summaryCounts.prizeCount}</strong></span>
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              <span>Non-comers: <strong className="text-slate-900">{summaryCounts.nonComerCount}</strong></span>
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              <span>Present: <strong className="text-slate-900">{summaryCounts.presentCount}</strong></span>
              <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
              <span className="font-semibold text-emerald-800">Total: {summaryCounts.totalCount}</span>
            </div>
          </div>

          {/* 3 Separate Draw Rounds Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            {(
              [
                {
                  key: 'prize' as DrawRoundType,
                  count: summaryCounts.prizeCount,
                  target: currentLot.roundTargets.prize,
                  poolSize: indexedPools.paidEligible.length,
                  hint: 'Eligible paid members',
                },
                {
                  key: 'consolation_non_comers' as DrawRoundType,
                  count: summaryCounts.nonComerCount,
                  target: currentLot.roundTargets.consolation_non_comers,
                  poolSize: indexedPools.nonComersEligible.length,
                  hint: 'Paid & Not Present',
                },
                {
                  key: 'consolation_present' as DrawRoundType,
                  count: summaryCounts.presentCount,
                  target: currentLot.roundTargets.consolation_present,
                  poolSize: indexedPools.presentEligible.length,
                  hint: 'Paid & Present (Separate Spinner)',
                },
              ]
            ).map((r) => {
              const selected = activeRound === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setActiveRound(r.key)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    selected
                      ? r.key === 'consolation_present'
                        ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-400/25'
                        : 'bg-emerald-50/70 border-emerald-600 ring-2 ring-emerald-500/20'
                      : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs sm:text-sm font-bold text-slate-900">
                      {ROUND_META[r.key].shortLabel}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-800 tabular-nums">
                      {r.count}/{r.target}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                    {r.hint} · {r.poolSize} available
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Draw Stage (Separate spinner instance for Consolation — Present Members!) */}
        <section id="draw-stage">
          <DrawSpinnerStage
            key={activeRound === 'consolation_present' ? 'present-spinner' : 'primary-spinner'}
            roundType={activeRound}
            roundTitle={ROUND_META[activeRound].title}
            eligiblePool={activeRoundPool}
            roundTarget={activeRoundTarget}
            roundWinnersCount={activeRoundWinnersCount}
            isRoundComplete={isActiveRoundComplete}
            nextRoundLabel={
              activeRound === 'prize'
                ? 'Consolation — Non-Comers'
                : activeRound === 'consolation_non_comers'
                ? 'Consolation — Present Members'
                : undefined
            }
            onNextRound={() => {
              if (activeRound === 'prize') setActiveRound('consolation_non_comers');
              else if (activeRound === 'consolation_non_comers') setActiveRound('consolation_present');
            }}
            onSpinEnd={handleSpinEnd}
          />
        </section>

        {/* Scrollable Paid-Number Bubbles Grid (Read-Only Viewer Display) */}
        <MemberBubbleGrid
          allMembers={currentLot.members}
          counts={indexedPools.counts}
        />

        {/* Clean Read-Only Winners Board (Admin Report & Exports live in Admin Panel) */}
        <section
          id="winners-board"
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
        >
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Draw Winners · {monthLabel}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-1 tabular-nums">
                <span>Prize winners: <strong className="text-slate-900">{summaryCounts.prizeCount}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Consolation — non-comers: <strong className="text-slate-900">{summaryCounts.nonComerCount}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>Consolation — present members: <strong className="text-slate-900">{summaryCounts.presentCount}</strong></span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-semibold text-emerald-800">Total winners: {summaryCounts.totalCount}</span>
              </div>
            </div>
          </div>

          {currentLot.winners.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-slate-500">
              <Trophy className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                No winners drawn yet for {monthLabel}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[320px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Member No</th>
                    <th className="py-2.5 px-4 font-semibold">Member Name</th>
                    <th className="py-2.5 px-4 font-semibold">Prize Category</th>
                    <th className="py-2.5 px-4 font-semibold">Attendance</th>
                    <th className="py-2.5 px-4 font-semibold">Round Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentLot.winners.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900 tabular-nums">
                        {w.chitNo}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">
                        {w.name}
                      </td>
                      <td className="py-2.5 px-4 text-emerald-800 font-medium">
                        {w.prizeCategoryLabel}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {w.present ? 'Present' : 'Not Present'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums">
                        {w.roundResult}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Grounded Footer with Clickable Panasuna Chit Funds Logo -> Admin Panel */}
      <footer className="bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setIsAdminModalOpen(true)}
            className="group rounded-xl p-1.5 -ml-1.5 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            aria-label="Panasuna Chit Funds — Open Admin Panel"
            title="Open Admin Panel"
          >
            <PanasunaLogo size="md" />
          </button>

          <div className="text-xs text-slate-500 text-center sm:text-right">
            <span>Only Paid members are eligible for draw rounds</span>
            <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
            <span>{monthLabel}</span>
          </div>
        </div>
      </footer>

      {/* Larger Winner Display (Single Button: Remove & Continue) */}
      <WinnerModal
        winnerRecord={activeWinnerModal?.record || null}
        winnerMemberId={activeWinnerModal?.memberId || null}
        onRemoveAndContinue={handleRemoveAndContinue}
      />

      {/* Admin Panel Modal (Peri / Peri@007) — Houses ALL Admin Features */}
      <AdminPanelModal
        isOpen={isAdminModalOpen}
        isAuthenticated={isAdminAuthenticated}
        onAuthenticate={() => setIsAdminAuthenticated(true)}
        onLogout={() => {
          setIsExcelModalOpen(false);
          setIsAdminAuthenticated(false);
        }}
        onClose={() => setIsAdminModalOpen(false)}
        config={config}
        onUpdateConfig={setConfig}
        activeMonthKey={activeMonthKey}
        onChangeMonthKey={setActiveMonthKey}
        monthLabel={monthLabel}
        roundTargets={currentLot.roundTargets}
        onUpdateRoundTargets={handleUpdateRoundTargets}
        allMembers={currentLot.members}
        winners={currentLot.winners}
        onTogglePaid={handleTogglePaid}
        onTogglePresent={handleTogglePresent}
        onBulkMarkPresent={handleBulkMarkPresent}
        onAddMember={handleAddMember}
        onDeleteMember={handleDeleteMember}
        onOpenExcelUpload={() => setIsExcelModalOpen(true)}
        onResetToSample={handleResetToSample}
      />

      {/* Excel Upload Modal (Only accessible after Admin sign-in) */}
      {isAdminAuthenticated && (
        <ExcelUploadModal
          isOpen={isExcelModalOpen}
          onClose={() => setIsExcelModalOpen(false)}
          onImportMembers={(imported, fileName) => {
            handleBackgroundBatchImport(imported, fileName);
            setIsAdminModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
