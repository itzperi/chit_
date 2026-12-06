export interface ChitMember {
  id: string;
  chitNo: string;
  name: string;
  paid: boolean;
  rawStatus: string;
  amount?: string;
  phone?: string;
  excludedManually?: boolean;
}

export interface DrawWinner {
  id: string;
  chitNo: string;
  name: string;
  amount?: string;
  powerPercent: number;
  peakRpm: number;
  timestamp: string;
  roundNumber: number;
}

export interface ChitConfig {
  companyTitle: string;
  chitGroupName: string;
  drawRoundLabel: string;
  soundEnabled: boolean;
  removeWinnerAfterDraw: boolean;
}

export interface ColumnMapping {
  chitNoCol: string;
  nameCol: string;
  statusCol: string;
  amountCol: string;
  phoneCol: string;
}

export interface ParsedExcelSheet {
  fileName: string;
  sheetName: string;
  headers: string[];
  rows: Record<string, unknown>[];
  detectedMapping: ColumnMapping;
}
