import * as XLSX from 'xlsx';
import type { ChitMember, ColumnMapping, DrawWinner, ParsedExcelSheet } from '../types/chit';

const PAID_EXACT_VALUES = new Set([
  'paid',
  'yes',
  'y',
  'true',
  '1',
  'completed',
  'done',
  'received',
  'cleared',
  'ok',
  'p',
  'settled',
  'verified',
  '✓',
  '✔',
]);

const UNPAID_EXACT_VALUES = new Set([
  'unpaid',
  'no',
  'n',
  'false',
  '0',
  'pending',
  'due',
  'not paid',
  'notpaid',
  'un-paid',
  'overdue',
  'np',
  'x',
  'unsettled',
  '',
]);

export function evaluatePaidStatus(rawVal: unknown): { paid: boolean; rawStatus: string } {
  const rawString = String(rawVal ?? '').trim();
  const normalized = rawString.toLowerCase().replace(/\s+/g, ' ');

  if (UNPAID_EXACT_VALUES.has(normalized)) {
    return { paid: false, rawStatus: rawString || 'Unpaid' };
  }
  if (PAID_EXACT_VALUES.has(normalized)) {
    return { paid: true, rawStatus: rawString || 'Paid' };
  }
  if (
    normalized.includes('unpaid') ||
    normalized.includes('not paid') ||
    normalized.includes('pending') ||
    normalized.includes('overdue') ||
    normalized.includes('due')
  ) {
    return { paid: false, rawStatus: rawString || 'Unpaid' };
  }
  if (
    normalized.includes('paid') ||
    normalized.includes('received') ||
    normalized.includes('cleared') ||
    normalized.includes('settled')
  ) {
    return { paid: true, rawStatus: rawString || 'Paid' };
  }

  return { paid: false, rawStatus: rawString || 'Unpaid' };
}

function findBestHeader(headers: string[], candidates: string[]): string {
  const lowerHeaders = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase().replace(/[_-]+/g, ' ') }));

  for (const cand of candidates) {
    const exact = lowerHeaders.find((h) => h.norm === cand);
    if (exact) return exact.raw;
  }
  for (const cand of candidates) {
    const partial = lowerHeaders.find((h) => h.norm.includes(cand));
    if (partial) return partial.raw;
  }
  return '';
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const chitNoCol =
    findBestHeader(headers, [
      'chit no',
      'chit number',
      'chitno',
      'ticket no',
      'ticket number',
      'member no',
      'member number',
      'token no',
      'token',
      'number',
      'no',
      'sl no',
      'serial',
      'id',
      '#',
    ]) || headers[0] || '';

  const statusCol = findBestHeader(headers, [
    'payment status',
    'paid status',
    'status',
    'paid',
    'payment',
    'remitted',
    'remarks',
    'state',
  ]);

  const nameCol = findBestHeader(headers, [
    'member name',
    'subscriber name',
    'customer name',
    'name',
    'member',
    'subscriber',
    'customer',
    'party',
  ]);

  const amountCol = findBestHeader(headers, [
    'paid amount',
    'chit amount',
    'installment',
    'amount',
    'amt',
    'value',
  ]);

  const phoneCol = findBestHeader(headers, [
    'phone',
    'mobile',
    'contact',
    'tel',
    'whatsapp',
  ]);

  return {
    chitNoCol,
    nameCol,
    statusCol,
    amountCol,
    phoneCol,
  };
}

export async function parseExcelFile(file: File): Promise<ParsedExcelSheet> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('The uploaded workbook has no readable sheets.');
  }

  const worksheet = workbook.Sheets[sheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' });

  let headerRowIndex = 0;
  for (let i = 0; i < Math.min(rawMatrix.length, 10); i++) {
    const nonEmptyCount = (rawMatrix[i] || []).filter((c) => String(c ?? '').trim() !== '').length;
    if (nonEmptyCount >= 2) {
      headerRowIndex = i;
      break;
    }
  }

  const headerRow = rawMatrix[headerRowIndex] || [];
  const headers = headerRow
    .map((cell, idx) => {
      const text = String(cell ?? '').trim();
      return text || `Column ${idx + 1}`;
    })
    .filter((h, idx, arr) => h !== '' && arr.indexOf(h) === idx);

  if (headers.length === 0) {
    throw new Error('Could not find column headers in the Excel file.');
  }

  const rows: Record<string, unknown>[] = [];
  for (let r = headerRowIndex + 1; r < rawMatrix.length; r++) {
    const rowArr = rawMatrix[r] || [];
    const hasValue = rowArr.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasValue) continue;

    const record: Record<string, unknown> = {};
    headers.forEach((header, cIdx) => {
      record[header] = rowArr[cIdx] ?? '';
    });
    rows.push(record);
  }

  if (rows.length === 0) {
    throw new Error('No member rows found below the header row.');
  }

  return {
    fileName: file.name,
    sheetName,
    headers,
    rows,
    detectedMapping: detectColumnMapping(headers),
  };
}

export function mapRowsToMembers(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping
): ChitMember[] {
  const members: ChitMember[] = [];
  const seen = new Set<string>();

  rows.forEach((row, index) => {
    const rawNo = mapping.chitNoCol ? String(row[mapping.chitNoCol] ?? '').trim() : '';
    const rawName = mapping.nameCol ? String(row[mapping.nameCol] ?? '').trim() : '';
    const chitNo = rawNo || (rawName ? `#${index + 1}` : '');
    if (!chitNo) return;

    const statusEvaluation = mapping.statusCol
      ? evaluatePaidStatus(row[mapping.statusCol])
      : { paid: true, rawStatus: 'Paid' };

    const amount = mapping.amountCol ? String(row[mapping.amountCol] ?? '').trim() : '';
    const phone = mapping.phoneCol ? String(row[mapping.phoneCol] ?? '').trim() : '';

    let uniqueId = `${chitNo}-${index}`;
    while (seen.has(uniqueId)) {
      uniqueId = `${uniqueId}-dup`;
    }
    seen.add(uniqueId);

    members.push({
      id: uniqueId,
      chitNo,
      name: rawName || `Member ${chitNo}`,
      paid: statusEvaluation.paid,
      rawStatus: statusEvaluation.rawStatus,
      amount: amount || undefined,
      phone: phone || undefined,
      excludedManually: false,
    });
  });

  return members;
}

export function downloadSampleExcel() {
  const sampleRows = [
    { 'Chit No': 'CH-101', 'Member Name': 'Arun Kumar', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11201' },
    { 'Chit No': 'CH-102', 'Member Name': 'Priya Nair', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11202' },
    { 'Chit No': 'CH-103', 'Member Name': 'Karthik Rajan', 'Payment Status': 'Unpaid', 'Installment': '₹10,000', 'Phone': '98401 11203' },
    { 'Chit No': 'CH-104', 'Member Name': 'Meenakshi S', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11204' },
    { 'Chit No': 'CH-105', 'Member Name': 'Vijay Anand', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11205' },
    { 'Chit No': 'CH-106', 'Member Name': 'Deepa Lakshmi', 'Payment Status': 'Pending', 'Installment': '₹10,000', 'Phone': '98401 11206' },
    { 'Chit No': 'CH-107', 'Member Name': 'Suresh Babu', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11207' },
    { 'Chit No': 'CH-108', 'Member Name': 'Kavitha Devi', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11208' },
    { 'Chit No': 'CH-109', 'Member Name': 'Ramesh Iyer', 'Payment Status': 'Unpaid', 'Installment': '₹10,000', 'Phone': '98401 11209' },
    { 'Chit No': 'CH-110', 'Member Name': 'Anitha Menon', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11210' },
    { 'Chit No': 'CH-111', 'Member Name': 'Prakash Rao', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11211' },
    { 'Chit No': 'CH-112', 'Member Name': 'Nandini K', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11212' },
    { 'Chit No': 'CH-113', 'Member Name': 'Ganesh Murthy', 'Payment Status': 'Due', 'Installment': '₹10,000', 'Phone': '98401 11213' },
    { 'Chit No': 'CH-114', 'Member Name': 'Swathi Varma', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11214' },
    { 'Chit No': 'CH-115', 'Member Name': 'Harish Krishnan', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11215' },
    { 'Chit No': 'CH-116', 'Member Name': 'Revathi Mohan', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11216' },
    { 'Chit No': 'CH-117', 'Member Name': 'Bala Subramanian', 'Payment Status': 'Not Paid', 'Installment': '₹10,000', 'Phone': '98401 11217' },
    { 'Chit No': 'CH-118', 'Member Name': 'Divya Bharathi', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11218' },
    { 'Chit No': 'CH-119', 'Member Name': 'Manoj Kumar', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11219' },
    { 'Chit No': 'CH-120', 'Member Name': 'Shalini Patel', 'Payment Status': 'Paid', 'Installment': '₹10,000', 'Phone': '98401 11220' },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Chit Members');
  XLSX.writeFile(wb, 'sample_chit_fund_members.xlsx');
}

export function exportWinnersExcel(winners: DrawWinner[], groupTitle: string) {
  const rows = winners.map((w) => ({
    'Round': w.roundNumber,
    'Chit No': w.chitNo,
    'Member Name': w.name,
    'Amount': w.amount || '-',
    'Strike Power (%)': w.powerPercent,
    'Peak Speed (RPM)': w.peakRpm,
    'Drawn At': new Date(w.timestamp).toLocaleString(),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Draw Winners');
  const safeName = groupTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'chit_draw';
  XLSX.writeFile(wb, `${safeName}_winners.xlsx`);
}
