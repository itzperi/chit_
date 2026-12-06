import type { ChitConfig, ChitMember } from '../types/chit';

export const DEFAULT_CONFIG: ChitConfig = {
  companyTitle: 'Panasuna Chit Funds',
  chitGroupName: 'Panasuna Chit Funds · Monthly Draw',
  drawRoundLabel: 'Installment #12',
  soundEnabled: true,
  removeWinnerAfterDraw: false,
};

export const DEFAULT_MEMBERS: ChitMember[] = [
  { id: 'def-101', chitNo: '101', name: 'Arun Kumar', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-102', chitNo: '102', name: 'Priya Nair', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-103', chitNo: '103', name: 'Karthik Rajan', paid: false, rawStatus: 'Unpaid', amount: '₹10,000' },
  { id: 'def-104', chitNo: '104', name: 'Meenakshi S', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-105', chitNo: '105', name: 'Vijay Anand', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-106', chitNo: '106', name: 'Deepa Lakshmi', paid: false, rawStatus: 'Pending', amount: '₹10,000' },
  { id: 'def-107', chitNo: '107', name: 'Suresh Babu', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-108', chitNo: '108', name: 'Kavitha Devi', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-109', chitNo: '109', name: 'Ramesh Iyer', paid: false, rawStatus: 'Unpaid', amount: '₹10,000' },
  { id: 'def-110', chitNo: '110', name: 'Anitha Menon', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-111', chitNo: '111', name: 'Prakash Rao', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-112', chitNo: '112', name: 'Nandini K', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-113', chitNo: '113', name: 'Ganesh Murthy', paid: false, rawStatus: 'Due', amount: '₹10,000' },
  { id: 'def-114', chitNo: '114', name: 'Swathi Varma', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-115', chitNo: '115', name: 'Harish Krishnan', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-116', chitNo: '116', name: 'Revathi Mohan', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-117', chitNo: '117', name: 'Bala Subramanian', paid: false, rawStatus: 'Not Paid', amount: '₹10,000' },
  { id: 'def-118', chitNo: '118', name: 'Divya Bharathi', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-119', chitNo: '119', name: 'Manoj Kumar', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
  { id: 'def-120', chitNo: '120', name: 'Shalini Patel', paid: true, rawStatus: 'Paid', amount: '₹10,000' },
];
