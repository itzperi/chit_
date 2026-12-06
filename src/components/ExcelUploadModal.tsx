import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import type { ChitMember, ColumnMapping, ParsedExcelSheet } from '../types/chit';
import { downloadSampleExcel, mapRowsToMembers, parseExcelFile } from '../utils/excelParser';

interface ExcelUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportMembers: (members: ChitMember[], fileName: string) => void;
}

export const ExcelUploadModal: React.FC<ExcelUploadModalProps> = ({
  isOpen,
  onClose,
  onImportMembers,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsedSheet, setParsedSheet] = useState<ParsedExcelSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    chitNoCol: '',
    nameCol: '',
    statusCol: '',
    amountCol: '',
    phoneCol: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const previewMembers = useMemo(() => {
    if (!parsedSheet) return [];
    return mapRowsToMembers(parsedSheet.rows, mapping);
  }, [parsedSheet, mapping]);

  const paidCount = useMemo(
    () => previewMembers.filter((m) => m.paid).length,
    [previewMembers]
  );

  const unpaidCount = previewMembers.length - paidCount;

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const sheet = await parseExcelFile(file);
      setParsedSheet(sheet);
      setMapping(sheet.detectedMapping);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this Excel file.');
    }
  };

  const handleApply = () => {
    if (!parsedSheet || previewMembers.length === 0) return;
    onImportMembers(previewMembers, parsedSheet.fileName);
    setParsedSheet(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-upload-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 id="excel-upload-title" className="font-display text-lg font-bold text-slate-900">
                Upload Chit Members Excel
              </h2>
              <p className="text-xs text-slate-500">
                Only Paid numbers will be loaded onto the spinning wheel; all numbers stay visible in the ledger.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close Excel uploader"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Dropzone + Sample Download */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-emerald-600 bg-emerald-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <Upload className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-800">
              {parsedSheet
                ? `Loaded: ${parsedSheet.fileName} (${parsedSheet.rows.length} rows)`
                : 'Drop your .xlsx, .xls, or .csv sheet here'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Include columns for Chit No, Member Name, and Payment Status (Paid / Unpaid).
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                {parsedSheet ? 'Choose Another File' : 'Select Excel File'}
              </button>
              <button
                type="button"
                onClick={downloadSampleExcel}
                className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample Excel
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = '';
              }}
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          {/* Column Mapping & Preview */}
          {parsedSheet && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Chit / Ticket No Column
                  </label>
                  <select
                    value={mapping.chitNoCol}
                    onChange={(e) => setMapping({ ...mapping, chitNoCol: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    {parsedSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Payment Status Column (Paid/Unpaid)
                  </label>
                  <select
                    value={mapping.statusCol}
                    onChange={(e) => setMapping({ ...mapping, statusCol: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    <option value="">(Assume All Paid)</option>
                    {parsedSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Member Name Column
                  </label>
                  <select
                    value={mapping.nameCol}
                    onChange={(e) => setMapping({ ...mapping, nameCol: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    <option value="">(None — Number Only)</option>
                    {parsedSheet.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Classification Summary Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="font-semibold text-slate-900">
                    All Numbers: {previewMembers.length}
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Paid (Going to Wheel): {paidCount}
                  </span>
                  <span className="text-rose-700 font-semibold">
                    Unpaid (Excluded from Wheel): {unpaidCount}
                  </span>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-56">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Chit No</th>
                        <th className="py-2.5 px-3 font-semibold">Member Name</th>
                        <th className="py-2.5 px-3 font-semibold">Excel Value</th>
                        <th className="py-2.5 px-3 font-semibold">Wheel Eligibility</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewMembers.slice(0, 12).map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900 tabular-nums">
                            {m.chitNo}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{m.name}</td>
                          <td className="py-2 px-3 text-slate-500">{m.rawStatus}</td>
                          <td className="py-2 px-3">
                            {m.paid ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Included on Wheel
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                                <Clock className="w-3.5 h-3.5" />
                                Excluded (Unpaid)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {previewMembers.length > 12 && (
                  <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
                    Showing first 12 of {previewMembers.length} total rows.
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!parsedSheet || paidCount === 0}
            onClick={handleApply}
            className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Load {paidCount > 0 ? `${paidCount} Paid Numbers` : 'Numbers'} to Wheel
          </button>
        </div>
      </div>
    </div>
  );
};
