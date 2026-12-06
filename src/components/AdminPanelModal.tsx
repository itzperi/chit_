import React, { useMemo, useState } from 'react';
import {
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
  X,
} from 'lucide-react';
import type { ChitConfig, ChitMember } from '../types/chit';
import { downloadSampleExcel } from '../utils/excelParser';
import { PanasunaLogo } from './PanasunaLogo';

interface AdminPanelModalProps {
  isOpen: boolean;
  isAuthenticated: boolean;
  onAuthenticate: () => void;
  onLogout: () => void;
  onClose: () => void;
  config: ChitConfig;
  onUpdateConfig: (next: ChitConfig) => void;
  allMembers: ChitMember[];
  onTogglePaid: (memberId: string) => void;
  onAddMember: (chitNo: string, name: string, paid: boolean, amount?: string) => void;
  onDeleteMember: (memberId: string) => void;
  onOpenExcelUpload: () => void;
  onResetToSample: () => void;
  onClearWinners: () => void;
  winnerCount: number;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  isAuthenticated,
  onAuthenticate,
  onLogout,
  onClose,
  config,
  onUpdateConfig,
  allMembers,
  onTogglePaid,
  onAddMember,
  onDeleteMember,
  onOpenExcelUpload,
  onResetToSample,
  onClearWinners,
  winnerCount,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [newChitNo, setNewChitNo] = useState('');
  const [newName, setNewName] = useState('');
  const [newPaid, setNewPaid] = useState(true);
  const [newAmount, setNewAmount] = useState('');
  const [filterText, setFilterText] = useState('');

  const paidCount = useMemo(() => allMembers.filter((m) => m.paid).length, [allMembers]);
  const unpaidCount = allMembers.length - paidCount;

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
      newAmount.trim() || undefined
    );
    setNewChitNo('');
    setNewName('');
    setNewAmount('');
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
              Sign in as Panasuna Chit Funds administrator to upload Excel sheets, manage paid members, and configure the draw.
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
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Admin Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 id="admin-panel-title" className="font-display text-lg font-bold text-slate-900">
                Panasuna Chit Funds — Admin Panel
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Signed in as Peri · {paidCount} Paid on Wheel · {unpaidCount} Unpaid Excluded · {allMembers.length} Total Numbers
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

        {/* Admin Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Excel & Draw Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Excel Roster Import
                </h3>
              </div>
              <p className="text-xs text-slate-600">
                Upload your company chit spreadsheet. Only members marked Paid are added to the spinning wheel; all numbers remain listed below.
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
                  Sample Template
                </button>
                <button
                  type="button"
                  onClick={onResetToSample}
                  className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Demo
                </button>
              </div>
            </div>

            {/* Draw Configuration */}
            <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Draw Settings
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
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
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Round / Month Label
                  </label>
                  <input
                    type="text"
                    value={config.drawRoundLabel}
                    onChange={(e) =>
                      onUpdateConfig({ ...config, drawRoundLabel: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.removeWinnerAfterDraw}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        removeWinnerAfterDraw: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Auto-remove winner after draw
                </label>
                {winnerCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearWinners}
                    className="text-xs font-medium text-rose-700 hover:underline"
                  >
                    Clear Winners ({winnerCount})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Add Single Member Manually */}
          <form
            onSubmit={handleAddSubmit}
            className="flex flex-wrap items-end gap-2.5 p-4 border border-slate-200 rounded-xl bg-white"
          >
            <div className="w-28">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Chit No *
              </label>
              <input
                type="text"
                required
                value={newChitNo}
                onChange={(e) => setNewChitNo(e.target.value)}
                placeholder="e.g. 121"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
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
                Amount
              </label>
              <input
                type="text"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                placeholder="₹10,000"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="w-28">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Status
              </label>
              <select
                value={newPaid ? 'paid' : 'unpaid'}
                onChange={(e) => setNewPaid(e.target.value === 'paid')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap h-[30px]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Number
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
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter chit no or name..."
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white w-56"
              />
            </div>

            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Chit No</th>
                    <th className="py-2.5 px-4 font-semibold">Name</th>
                    <th className="py-2.5 px-4 font-semibold">Amount</th>
                    <th className="py-2.5 px-4 font-semibold">Payment Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="py-2 px-4 font-mono font-bold text-slate-900 tabular-nums">
                        {m.chitNo}
                      </td>
                      <td className="py-2 px-4 text-slate-700">{m.name}</td>
                      <td className="py-2 px-4 font-mono text-slate-500 tabular-nums">
                        {m.amount || '—'}
                      </td>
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
                              Paid (On Wheel)
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              Unpaid (Excluded)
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
