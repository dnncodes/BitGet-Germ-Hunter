// src/utils/csvSanitizer.ts
// RFC 4180 CSV serializer with OWASP spreadsheet formula-injection neutralization.
// Prefixes dangerous leading characters (=, +, -, @, \t, \r) with a single quote
// so Excel, LibreOffice, and Google Sheets never evaluate exported token metadata as formulas.

const FORMULA_TRIGGER_RE = /^[\t\r\n]*[=+\-@]/;

export function sanitizeCsvFormulaValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (FORMULA_TRIGGER_RE.test(str) || str.startsWith('\t') || str.startsWith('\r')) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  const safe = sanitizeCsvFormulaValue(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSafeCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\n');
}
