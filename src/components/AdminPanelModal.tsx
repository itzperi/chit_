import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import type { ChitConfig, ChitMember, DrawWinner, RoundTargets } from '../types/chit';
import { downloadSampleExcel } from '../utils/excelParser';
import { MonthlyReportPanel } from './MonthlyReportPanel';
import { PanasunaLogo } from './PanasunaLogo';

type AdminTab = 'setup' | 'members' | 'report';

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const YEARS = ['2024', '2025', '2026', '2027', '2028', '2029', '2030'];

interface AdminPanelModalProps {
  isOpen: boolean;
  isAuthenticated: boolean;
  onAuthenticate: () => void;
  onLogout: () => void;
  onClose: () => void;
  config: ChitConfig;
  onUpdateConfig: (next: ChitConfig) => void;
  activeMonthKey: string;
  onChangeMonthKey: (monthKey: string) => void;
  monthLabel: string;
  roundTargets: RoundTargets;
  onUpdateRoundTargets: (next: RoundTargets) => void;
  allMembers: ChitMember[];
  winners: DrawWinner[];
  onTogglePaid: (memberId: string) => void;
  onTogglePresent: (memberId: string) => void;
  onBulkMarkPresent: (chitNumbers: string[]) => void;
  onAddMember: (chitNo: string, name: string, paid: boolean, present: boolean) => void;
  onDeleteMember: (memberId: string) => void;
  onOpenExcelUpload: () => void;
  onResetToSample: () => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  isAuthenticated,
  onAuthenticate,
  onLogout,
  onClose,
  config,
  onUpdateConfig,
  activeMonthKey,
  onChangeMonthKey,
  monthLabel,
  roundTargets,
  onUpdateRoundTargets,
  allMembers,
  winners,
  onTogglePaid,
  onTogglePresent,
  onBulkMarkPresent,
  onAddMember,
  onDeleteMember,
  onOpenExcelUpload,
  onResetToSample,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [adminTab, setAdminTab] = useState<AdminTab>('setup');

  const [newChitNo, setNewChitNo] = useState('');
  const [newName, setNewName] = useState('');
  const [newPaid, setNewPaid] = useState(true);
  const [newPresent, setNewPresent] = useState(false);
  const [bulkPresentInput, setBulkPresentInput] = useState('');
  const [filterText, setFilterText] = useState('');
  const [visibleRows, setVisibleRows] = useState(100);

  const paidCount = useMemo(() => allMembers.filter((m) => m.paid).length, [allMembers]);
  const presentPaidCount = useMemo(
    () => allMembers.filter((m) => m.paid && m.present).length,
    [allMembers]
  );

  const filteredMembers = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return allMembers;
    return allMembers.filter(
      (m) =>
        m.chitNo.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.rawStatus.toLowerCase().includes(q)
    );
  }, [allMembers, filterText]);

  if (!isOpen) return null;

  const [selectedYear, selectedMonth] = activeMonthKey.split('-');

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim() === 'Peri' && password === 'Peri@007') {
      setAuthError('');
      setUsername('');
      setPassword('');
      onAuthenticate();
    } else {
      setAuthError('Invalid username or password. Please check your credentials.');
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNo = newChitNo.trim();
    if (!trimmedNo) return;
    onAddMember(
      trimmedNo,
      newName.trim() || `Member ${trimmedNo}`,
      newPaid,
      newPresent
    );
    setNewChitNo('');
    setNewName('');
  };

  if (!isAuthenticated) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-login-title"
      >
        <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-700" />
              <h2 id="admin-login-title" className="font-display text-base font-bold text-slate-900">
                Admin Panel Login
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Close login"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            <div className="pb-1">
              <PanasunaLogo size="sm" />
            </div>
            <p className="text-xs text-slate-500">
              Sign in as Panasuna Chit Funds administrator to upload Excel sheets, manage monthly lots, mark attendance, set round targets, and export reports.
            </p>

            <div>
              <label htmlFor="admin-username" className="block text-xs font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            {authError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Sign In to Admin Panel
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Admin Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 id="admin-panel-title" className="font-display text-lg font-bold text-slate-900">
                Panasuna Chit Funds — Admin Panel
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Signed in as Peri · Lot: {monthLabel} · {paidCount} Paid · {presentPaidCount} Present Paid · {allMembers.length} Total
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock Admin
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Close admin panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Admin Navigation Tabs */}
        <div className="px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdminTab('setup')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              adminTab === 'setup'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Excel Upload, Monthly Lot &amp; Rounds
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('members')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              adminTab === 'members'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Members &amp; Attendance ({allMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('report')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              adminTab === 'report'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Monthly Report &amp; Exports ({winners.length})
          </button>
        </div>

        {/* Admin Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {adminTab === 'setup' && (
            <>
              {/* Monthly Lot Selector */}
              <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Monthly Chit Lot Selection
                    </h3>
                    <p className="text-xs text-slate-500">
                      All uploaded members and drawn winners are saved separately under the selected month and year.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Lot Month"
                    value={selectedMonth}
                    onChange={(e) => onChangeMonthKey(`${selectedYear}-${e.target.value}`)}
                    className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Lot Year"
                    value={selectedYear}
                    onChange={(e) => onChangeMonthKey(`${e.target.value}-${selectedMonth}`)}
                    className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-900 font-mono"
                  >
                    {YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Excel Upload & Round Target Counts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Excel Roster Import (Col A / C / Q)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600">
                    Reads Column A (RD / Chit No), Column C (Member Name), and Column Q (Paid / Not Paid) with duplicate &amp; validation highlighting before background allotment.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onOpenExcelUpload}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Excel Sheet
                    </button>
                    <button
                      type="button"
                      onClick={downloadSampleExcel}
                      className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      1,400-Row Template
                    </button>
                    <button
                      type="button"
                      onClick={onResetToSample}
                      className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Load 1,400 Demo
                    </button>
                  </div>
                </div>

                {/* 3-Round Winner Counts & Group Title */}
                <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Auction Round Winner Counts &amp; Title
                  </h3>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Chit Group Title
                    </label>
                    <input
                      type="text"
                      value={config.chitGroupName}
                      onChange={(e) =>
                        onUpdateConfig({ ...config, chitGroupName: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Prize Winners
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={roundTargets.prize}
                        onChange={(e) =>
                          onUpdateRoundTargets({
                            ...roundTargets,
                            prize: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Non-Comers
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={roundTargets.consolation_non_comers}
                        onChange={(e) =>
                          onUpdateRoundTargets({
                            ...roundTargets,
                            consolation_non_comers: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Present (Max 75)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={75}
                        value={roundTargets.consolation_present}
                        onChange={(e) =>
                          onUpdateRoundTargets({
                            ...roundTargets,
                            consolation_present: Math.min(75, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {adminTab === 'members' && (
            <>
              {/* Quick Bulk Present Attendance Marker */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const nums = bulkPresentInput
                    .split(/[\s,;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (nums.length > 0) {
                    onBulkMarkPresent(nums);
                    setBulkPresentInput('');
                  }
                }}
                className="flex flex-wrap items-end gap-2.5 p-4 border border-slate-200 rounded-xl bg-amber-50/40"
              >
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Quick Mark Present by RD / Chit Numbers (comma or space separated)
                  </label>
                  <input
                    type="text"
                    value={bulkPresentInput}
                    onChange={(e) => setBulkPresentInput(e.target.value)}
                    placeholder="e.g. 12, 45, 108, 320"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg h-[30px] whitespace-nowrap"
                >
                  Mark Present
                </button>
              </form>

              {/* Add Single Member Manually */}
              <form
                onSubmit={handleAddSubmit}
                className="flex flex-wrap items-end gap-2.5 p-4 border border-slate-200 rounded-xl bg-white"
              >
                <div className="w-28">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    RD / Chit No *
                  </label>
                  <input
                    type="text"
                    required
                    value={newChitNo}
                    onChange={(e) => setNewChitNo(e.target.value)}
                    placeholder="e.g. 1401"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div className="flex-1 min-w-[150px]">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Member Name
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Subscriber name"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="w-28">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Payment
                  </label>
                  <select
                    value={newPaid ? 'paid' : 'unpaid'}
                    onChange={(e) => setNewPaid(e.target.value === 'paid')}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="paid">Paid</option>
                    <option value="unpaid">Not Paid</option>
                  </select>
                </div>
                <div className="w-32">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Attendance
                  </label>
                  <select
                    value={newPresent ? 'present' : 'absent'}
                    onChange={(e) => setNewPresent(e.target.value === 'present')}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="absent">Not Present</option>
                    <option value="present">Present</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap h-[30px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Member
                </button>
              </form>

              {/* All Numbers Management Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    All Chit Numbers ({allMembers.length})
                  </h3>
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => {
                      setFilterText(e.target.value);
                      setVisibleRows(100);
                    }}
                    placeholder="Filter RD no or name..."
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white w-56"
                  />
                </div>

                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">RD / Chit No</th>
                        <th className="py-2.5 px-4 font-semibold">Name</th>
                        <th className="py-2.5 px-4 font-semibold">Payment Status</th>
                        <th className="py-2.5 px-4 font-semibold">Attendance</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMembers.slice(0, visibleRows).map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/80">
                          <td className="py-2 px-4 font-mono font-bold text-slate-900 tabular-nums">
                            {m.chitNo}
                          </td>
                          <td className="py-2 px-4 text-slate-700">{m.name}</td>
                          <td className="py-2 px-4">
                            <button
                              type="button"
                              onClick={() => onTogglePaid(m.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                m.paid
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              }`}
                            >
                              {m.paid ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Paid
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  Not Paid
                                </>
                              )}
                            </button>
                          </td>
                          <td className="py-2 px-4">
                            <button
                              type="button"
                              onClick={() => onTogglePresent(m.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                                m.present
                                  ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {m.present ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Present
                                </>
                              ) : (
                                <>
                                  <UserMinus className="w-3.5 h-3.5" />
                                  Not Present
                                </>
                              )}
                            </button>
                          </td>
                          <td className="py-2 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteMember(m.id)}
                              className="p-1 text-slate-400 hover:text-rose-700 rounded"
                              aria-label={`Remove ${m.chitNo}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredMembers.length > visibleRows && (
                    <div className="p-3 text-center bg-slate-50 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setVisibleRows((r) => r + 150)}
                        className="text-xs font-semibold text-emerald-700 hover:underline tabular-nums"
                      >
                        Show more ({filteredMembers.length - visibleRows} remaining)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {adminTab === 'report' && (
            <MonthlyReportPanel
              winners={winners}
              monthLabel={monthLabel}
              targets={roundTargets}
            />
          )}
        </div>
      </div>
    </div>
  );
};
