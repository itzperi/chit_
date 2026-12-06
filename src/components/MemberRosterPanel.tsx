import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Search, Trophy, Users } from 'lucide-react';
import type { ChitMember, DrawWinner } from '../types/chit';
import { exportWinnersExcel } from '../utils/excelParser';

export type RosterTab = 'paid' | 'all' | 'winners';

interface MemberRosterPanelProps {
  allMembers: ChitMember[];
  paidMembers: ChitMember[];
  winners: DrawWinner[];
  groupTitle: string;
  activeTab: RosterTab;
  onTabChange: (tab: RosterTab) => void;
  onRestoreMember?: (id: string) => void;
}

export const MemberRosterPanel: React.FC<MemberRosterPanelProps> = ({
  allMembers,
  paidMembers,
  winners,
  groupTitle,
  activeTab,
  onTabChange,
  onRestoreMember,
}) => {
  const [search, setSearch] = useState('');

  const unpaidCount = useMemo(
    () => allMembers.filter((m) => !m.paid).length,
    [allMembers]
  );

  const filteredPaid = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return paidMembers;
    return paidMembers.filter(
      (m) =>
        m.chitNo.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q)
    );
  }, [paidMembers, search]);

  const filteredAll = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allMembers;
    return allMembers.filter(
      (m) =>
        m.chitNo.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.rawStatus.toLowerCase().includes(q)
    );
  }, [allMembers, search]);

  return (
    <section
      id="roster-panel"
      className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs h-full min-h-[520px] max-h-[680px]"
    >
      {/* Header + Segmented Tabs */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Member Ledger
          </h2>
          <div className="text-xs text-slate-500 tabular-nums">
            <span>{paidMembers.length} Paid</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
            <span>{unpaidCount} Unpaid</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
            <span>{allMembers.length} Total</span>
          </div>
        </div>

        {/* Segmented Control */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => onTabChange('paid')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
              activeTab === 'paid'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            On Wheel ({paidMembers.length})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('all')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
              activeTab === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Numbers ({allMembers.length})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('winners')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
              activeTab === 'winners'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Winners ({winners.length})
          </button>
        </div>

        {/* Search Input (for member tabs) */}
        {activeTab !== 'winners' && (
          <div className="relative mt-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chit no or member name..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        )}
      </div>

      {/* Tab Content Area */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {activeTab === 'paid' && (
          <>
            {filteredPaid.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-8 h-full text-slate-500">
                <Users className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-700">
                  {paidMembers.length === 0
                    ? 'No paid numbers active on the wheel'
                    : 'No matching paid members'}
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Upload an Excel file from the footer or verify payment statuses in the Admin Panel.
                </p>
              </div>
            ) : (
              filteredPaid.map((member, index) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400 w-6 tabular-nums shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {member.chitNo}
                        </span>
                        <span className="text-sm text-slate-700 truncate">
                          {member.name}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-2">
                    {member.amount && (
                      <span className="font-mono text-xs text-slate-500 tabular-nums hidden sm:inline">
                        {member.amount}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Paid
                    </span>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'all' && (
          <>
            {filteredAll.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-8 h-full text-slate-500">
                <Users className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-700">No matching numbers</p>
              </div>
            ) : (
              filteredAll.map((member, index) => {
                const isExcludedAfterWin = member.paid && member.excludedManually;
                const isEligible = member.paid && !member.excludedManually;

                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between px-4 py-2.5 transition-colors ${
                      !member.paid ? 'bg-slate-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-slate-400 w-6 tabular-nums shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              member.paid ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {member.chitNo}
                          </span>
                          <span
                            className={`text-sm truncate ${
                              member.paid ? 'text-slate-700' : 'text-slate-400'
                            }`}
                          >
                            {member.name}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 ml-2">
                      {isEligible && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid · On Wheel
                        </span>
                      )}
                      {isExcludedAfterWin && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-amber-700 font-medium">Drawn</span>
                          {onRestoreMember && (
                            <button
                              type="button"
                              onClick={() => onRestoreMember(member.id)}
                              className="text-xs font-medium text-emerald-700 hover:underline"
                            >
                              Restore
                            </button>
                          )}
                        </div>
                      )}
                      {!member.paid && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                          <Clock className="w-3.5 h-3.5" />
                          {member.rawStatus || 'Unpaid'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'winners' && (
          <>
            {winners.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-8 h-full text-slate-500">
                <Trophy className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-700">No winners drawn yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Pull the Strike Bar or drag the wheel to run your first chit fund draw.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-100">
                  <span className="text-xs font-medium text-slate-600">
                    Draw Log ({winners.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => exportWinnersExcel(winners, groupTitle)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Excel
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {winners.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                            Round #{w.roundNumber}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {w.chitNo}
                          </span>
                          <span className="text-sm font-medium text-slate-700 truncate">
                            {w.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Force {w.powerPercent}% · Peak {w.peakRpm} RPM ·{' '}
                          {new Date(w.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      {w.amount && (
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0 ml-2">
                          {w.amount}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
