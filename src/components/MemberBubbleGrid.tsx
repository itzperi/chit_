import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Search, UserCheck, Users } from 'lucide-react';
import type { BubbleFilterType, ChitMember } from '../types/chit';

interface MemberBubbleGridProps {
  allMembers: ChitMember[];
  counts: {
    all: number;
    paid: number;
    notPaid: number;
    present: number;
    notPresent: number;
  };
}

export const MemberBubbleGrid: React.FC<MemberBubbleGridProps> = ({
  allMembers,
  counts,
}) => {
  const [filter, setFilter] = useState<BubbleFilterType>('paid');
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(180);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMembers.filter((m) => {
      if (filter === 'paid' && !m.paid) return false;
      if (filter === 'not_paid' && m.paid) return false;
      if (filter === 'present' && !m.present) return false;
      if (filter === 'not_present' && m.present) return false;

      if (!q) return true;
      return (
        m.chitNo.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q)
      );
    });
  }, [allMembers, filter, search]);

  const filterButtons: { key: BubbleFilterType; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'paid', label: 'Paid', count: counts.paid },
    { key: 'not_paid', label: 'Not paid', count: counts.notPaid },
    { key: 'present', label: 'Present', count: counts.present },
    { key: 'not_present', label: 'Not present', count: counts.notPresent },
  ];

  const displayed = filteredMembers.slice(0, visibleLimit);

  return (
    <section
      id="member-bubbles"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs"
    >
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
            Member Number Bubbles
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Showing {displayed.length} of {filteredMembers.length} matching numbers
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(180);
            }}
            placeholder="Search RD no or name..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Filters: All, Paid, Not paid, Present, Not present */}
      <div className="flex flex-wrap items-center gap-1.5 py-3 border-b border-slate-100">
        {filterButtons.map((btn) => {
          const active = filter === btn.key;
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => {
                setFilter(btn.key);
                setVisibleLimit(180);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {btn.label} ({btn.count})
            </button>
          );
        })}
      </div>

      {/* Scrollable Bubble Grid */}
      <div className="mt-4 max-h-[380px] overflow-y-auto pr-1">
        {displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
            <Users className="w-8 h-8 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">No numbers match this filter</p>
            <p className="text-xs text-slate-500 mt-1">
              Try switching filters or clearing your search query.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2">
              {displayed.map((m) => {
                const isDrawn = m.excludedManually;

                let bubbleStyle = 'bg-slate-50 border-slate-200 text-slate-500';
                if (isDrawn) {
                  bubbleStyle = 'bg-amber-50/70 border-amber-200 text-amber-800 opacity-60';
                } else if (m.paid && m.present) {
                  bubbleStyle = 'bg-emerald-50 border-emerald-400 text-emerald-950';
                } else if (m.paid) {
                  bubbleStyle = 'bg-white border-emerald-200 text-slate-900';
                } else {
                  bubbleStyle = 'bg-rose-50/50 border-rose-200 text-rose-800';
                }

                return (
                  <div
                    key={m.id}
                    title={`${m.chitNo} · ${m.name} · ${m.paid ? 'Paid' : 'Not paid'} · ${
                      m.present ? 'Present' : 'Not present'
                    }${isDrawn ? ' · Drawn' : ''}`}
                    className={`flex flex-col items-start justify-between p-2 rounded-xl border text-left ${bubbleStyle}`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span
                        className={`font-mono text-xs font-extrabold tabular-nums truncate ${
                          isDrawn ? 'line-through' : ''
                        }`}
                      >
                        {m.chitNo}
                      </span>
                      {m.paid ? (
                        m.present ? (
                          <UserCheck className="w-3 h-3 text-emerald-700 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        )
                      ) : (
                        <Clock className="w-3 h-3 text-rose-500 shrink-0" />
                      )}
                    </div>

                    <div className="w-full text-[11px] font-medium truncate mt-0.5 text-slate-700">
                      {m.name}
                    </div>

                    <div className="flex items-center gap-1 mt-1 text-[10px] font-medium text-slate-500 truncate w-full">
                      <span>{isDrawn ? 'Won' : m.paid ? 'Paid' : 'Unpaid'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.present ? 'Pres.' : 'Abs.'}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredMembers.length > visibleLimit && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((v) => v + 240)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-emerald-800 transition-colors tabular-nums"
                >
                  Load more bubbles ({filteredMembers.length - visibleLimit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
