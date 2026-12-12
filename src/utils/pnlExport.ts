// src/utils/pnlExport.ts
import { GoldenGerm } from '../types';

export interface PnLRecord {
  ticker: string;
  name: string;
  chain: string;
  contractAddress: string;
  entryPrice: number;
  currentPrice: number;
  pnlPercent: number;
  liquidityUsd: number;
  marketCapUsd: number;
  arrsScore: number;
  recommendation: string;
  entryDate: string;
}

/**
 * Generate CSV string from array of Golden Germs
 */
export function generateGemsCsv(gems: GoldenGerm[]): string {
  const headers = [
    'Ticker',
    'Token Name',
    'Chain',
    'Contract Address',
    'Entry Price (USD)',
    'Current Price (USD)',
    'PnL (%)',
    'Liquidity (USD)',
    'Market Cap (USD)',
    'FDV (USD)',
    'ARRS Score',
    'Security Status',
    'Recommendation',
    'Entry Date',
    'Exported At'
  ];

  const nowIso = new Date().toISOString();

  const rows = gems.map((gem) => {
    const entryPrice = (gem as any).entry_price || gem.current_price;
    const currentPrice = gem.current_price;
    const pnl = entryPrice > 0 ? (((currentPrice - entryPrice) / entryPrice) * 100).toFixed(2) : '0.00';

    return [
      `"${gem.ticker}"`,
      `"${(gem.token_name || '').replace(/"/g, '""')}"`,
      `"${gem.chain}"`,
      `"${gem.contract_address}"`,
      entryPrice,
      currentPrice,
      pnl,
      gem.liquidity || 0,
      gem.market_cap || 0,
      gem.fdv || 0,
      gem.audit?.asymmetric_score ?? 'N/A',
      `"${gem.audit?.honeypot_safe ? 'VERIFIED_SAFE' : 'FLAGGED'}"`,
      `"${gem.ACTION?.recommendation || 'ACCUMULATE'}"`,
      `"${gem.entry_date || ''}"`,
      `"${nowIso}"`
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Trigger client-side browser file download for CSV
 */
export function exportGemsToCsv(gems: GoldenGerm[], filename = 'golden_germ_pnl_export.csv'): boolean {
  try {
    const csvContent = generateGemsCsv(gems);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  } catch (err) {
    console.error('Failed to export PnL CSV:', err);
    return false;
  }
}
