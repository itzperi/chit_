import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { ExcelUploadModal } from './components/ExcelUploadModal';
import { MemberRosterPanel, type RosterTab } from './components/MemberRosterPanel';
import { PanasunaLogo } from './components/PanasunaLogo';
import { PowerStrikeBar } from './components/PowerStrikeBar';
import { SpinningWheel, type SpinningWheelHandle, type SpinStats } from './components/SpinningWheel';
import { WinnerModal } from './components/WinnerModal';
import { DEFAULT_CONFIG, DEFAULT_MEMBERS } from './data/defaultMembers';
import type { ChitConfig, ChitMember, DrawWinner } from './types/chit';
import { soundEngine } from './utils/sound';

const STORAGE_KEYS = {
  members: 'chitspin_members_v1',
  winners: 'chitspin_winners_v1',
  config: 'panasuna_config_v2',
  sourceFile: 'chitspin_source_file_v1',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const wheelRef = useRef<SpinningWheelHandle | null>(null);

  const [allMembers, setAllMembers] = useState<ChitMember[]>(() =>
    loadFromStorage<ChitMember[]>(STORAGE_KEYS.members, DEFAULT_MEMBERS)
  );
  const [winners, setWinners] = useState<DrawWinner[]>(() =>
    loadFromStorage<DrawWinner[]>(STORAGE_KEYS.winners, [])
  );
  const [config, setConfig] = useState<ChitConfig>(() =>
    loadFromStorage<ChitConfig>(STORAGE_KEYS.config, DEFAULT_CONFIG)
  );
  const [sourceFileName, setSourceFileName] = useState<string>(() =>
    loadFromStorage<string>(STORAGE_KEYS.sourceFile, 'Sample Batch')
  );

  const [isSpinning, setIsSpinning] = useState(false);
  const [currentRpm, setCurrentRpm] = useState(0);
  const [rosterTab, setRosterTab] = useState<RosterTab>('paid');
  const [presentationMode, setPresentationMode] = useState(false);

  // Modal states
  const [activeWinner, setActiveWinner] = useState<{
    member: ChitMember;
    stats: SpinStats;
    roundNumber: number;
  } | null>(null);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  // Sync sound engine
  useEffect(() => {
    soundEngine.setEnabled(config.soundEnabled);
  }, [config.soundEnabled]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.members, JSON.stringify(allMembers));
      localStorage.setItem(STORAGE_KEYS.winners, JSON.stringify(winners));
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
      localStorage.setItem(STORAGE_KEYS.sourceFile, JSON.stringify(sourceFileName));
    } catch {
      // ignore storage quota errors
    }
  }, [allMembers, winners, config, sourceFileName]);

  // Only Paid members (and not removed after previous win) appear on the spinning wheel
  const paidWheelMembers = useMemo(
    () => allMembers.filter((m) => m.paid && !m.excludedManually),
    [allMembers]
  );

  const handleStrike = useCallback((power01: number) => {
    wheelRef.current?.launchWithPower(power01);
  }, []);

  const handleSpeedChange = useCallback((rpm: number, spinning: boolean) => {
    setCurrentRpm(rpm);
    setIsSpinning(spinning);
  }, []);

  const handleSpinEnd = useCallback(
    (winner: ChitMember, stats: SpinStats) => {
      const roundNumber = winners.length + 1;
      const record: DrawWinner = {
        id: `${winner.id}-${Date.now()}`,
        chitNo: winner.chitNo,
        name: winner.name,
        amount: winner.amount,
        powerPercent: stats.powerPercent,
        peakRpm: stats.peakRpm,
        timestamp: new Date().toISOString(),
        roundNumber,
      };
      setWinners((prev) => [record, ...prev]);

      if (config.removeWinnerAfterDraw) {
        setAllMembers((prev) =>
          prev.map((m) => (m.id === winner.id ? { ...m, excludedManually: true } : m))
        );
      }

      setActiveWinner({ member: winner, stats, roundNumber });
    },
    [config.removeWinnerAfterDraw, winners.length]
  );

  const handleShuffleWheel = () => {
    if (isSpinning) return;
    setAllMembers((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  };

  const handleImportMembers = (imported: ChitMember[], fileName: string) => {
    setAllMembers(imported);
    setSourceFileName(fileName);
    setRosterTab('paid');
  };

  const handleTogglePaid = (memberId: string) => {
    setAllMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? {
              ...m,
              paid: !m.paid,
              rawStatus: !m.paid ? 'Paid' : 'Unpaid',
              excludedManually: false,
            }
          : m
      )
    );
  };

  const handleAddMember = (chitNo: string, name: string, paid: boolean, amount?: string) => {
    const newMember: ChitMember = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chitNo,
      name,
      paid,
      rawStatus: paid ? 'Paid' : 'Unpaid',
      amount,
      excludedManually: false,
    };
    setAllMembers((prev) => [newMember, ...prev]);
  };

  const handleDeleteMember = (memberId: string) => {
    setAllMembers((prev) => prev.filter((m) => m.id !== memberId));
  };

  const handleRestoreMember = (memberId: string) => {
    setAllMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, excludedManually: false } : m))
    );
  };

  const handleRemoveWinnerAndClose = (memberId: string) => {
    setAllMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, excludedManually: true } : m))
    );
    setActiveWinner(null);
  };

  const handleResetToSample = () => {
    setAllMembers(DEFAULT_MEMBERS);
    setWinners([]);
    setSourceFileName('Sample Batch');
  };

  const jumpToRosterTab = (tab: RosterTab) => {
    setRosterTab(tab);
    const el = document.getElementById('roster-panel');
    if (el && window.innerWidth < 1024) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
      {/* Top Bar Contract: 3 Clean Zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="#wheel-arena"
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {config.companyTitle}
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#wheel-arena"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Spin Wheel
            </a>
            <button
              type="button"
              onClick={() => jumpToRosterTab('paid')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Paid Members
            </button>
            <button
              type="button"
              onClick={() => jumpToRosterTab('all')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              All Numbers
            </button>
            <button
              type="button"
              onClick={() => jumpToRosterTab('winners')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Winners
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setPresentationMode((v) => !v)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {presentationMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  Exit Present
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  Present View
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6">
        <div
          className={`grid gap-6 items-start ${
            presentationMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* Dominant Anchor: Wheel & Power Strike Bar Arena */}
          <section
            id="wheel-arena"
            className={`${
              presentationMode ? 'col-span-1 max-w-4xl mx-auto w-full' : 'lg:col-span-8'
            } bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs`}
          >
            {/* Studio Context Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {config.chitGroupName}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                  <span>{config.drawRoundLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">
                    {paidWheelMembers.length} Paid on Wheel
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{allMembers.length} All Numbers</span>
                  <span aria-hidden="true">·</span>
                  <span>Source: {sourceFileName}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isSpinning || paidWheelMembers.length < 2}
                  onClick={handleShuffleWheel}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Shuffle
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                  }
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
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

            {/* Wheel + Interactive Effort Power Strike Bar */}
            <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-6">
              <div className="flex-1 flex items-center justify-center w-full">
                <SpinningWheel
                  ref={wheelRef}
                  members={paidWheelMembers}
                  onSpinEnd={handleSpinEnd}
                  onSpeedChange={handleSpeedChange}
                />
              </div>

              <div className="flex items-center justify-center w-full lg:w-auto">
                <PowerStrikeBar
                  disabled={isSpinning}
                  memberCount={paidWheelMembers.length}
                  currentRpm={currentRpm}
                  onStrike={handleStrike}
                />
              </div>
            </div>

            {/* Clear Interactive Usage Guide */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Put effort into the Strike Bar (drag upward & release, or hold Spacebar) — more effort drives faster wheel velocity.
              </span>
              <span className="font-medium text-slate-600">
                Direct wheel flick also supported
              </span>
            </div>
          </section>

          {/* Right Panel: Paid on Wheel / All Numbers / Winners */}
          {!presentationMode && (
            <div className="lg:col-span-4">
              <MemberRosterPanel
                allMembers={allMembers}
                paidMembers={paidWheelMembers}
                winners={winners}
                groupTitle={config.chitGroupName}
                activeTab={rosterTab}
                onTabChange={setRosterTab}
                onRestoreMember={handleRestoreMember}
              />
            </div>
          )}
        </div>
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
            <span>Only Paid members spin on the wheel</span>
            <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
            <span>All numbers preserved in ledger</span>
          </div>
        </div>
      </footer>

      {/* Winner Celebration Modal */}
      <WinnerModal
        winner={activeWinner?.member || null}
        stats={activeWinner?.stats || null}
        roundNumber={activeWinner?.roundNumber || 1}
        onKeepAndClose={() => setActiveWinner(null)}
        onRemoveAndClose={handleRemoveWinnerAndClose}
      />

      {/* Admin Panel Modal (Peri / Peri@007) */}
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
        allMembers={allMembers}
        onTogglePaid={handleTogglePaid}
        onAddMember={handleAddMember}
        onDeleteMember={handleDeleteMember}
        onOpenExcelUpload={() => setIsExcelModalOpen(true)}
        onResetToSample={handleResetToSample}
        onClearWinners={() => setWinners([])}
        winnerCount={winners.length}
      />

      {/* Excel Upload Modal (Only accessible when Admin is authenticated) */}
      {isAdminAuthenticated && (
        <ExcelUploadModal
          isOpen={isExcelModalOpen}
          onClose={() => setIsExcelModalOpen(false)}
          onImportMembers={(imported, fileName) => {
            handleImportMembers(imported, fileName);
            setIsAdminModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
