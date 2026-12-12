import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, ShieldAlert, RefreshCw, AlertTriangle } from 'lucide-react';

interface AuditHistoryLogProps {
  contractAddress: string;
  ticker: string;
  tokenName: string;
  chain: string;
}

interface LiveAuditResponse {
  auditStatus: 'VERIFIED' | 'UNVERIFIED' | 'FAILED';
  provider?: string;
  isHoneypot?: boolean | null;
  buyTaxPct?: number | null;
  sellTaxPct?: number | null;
  isMintable?: boolean | null;
  isProxy?: boolean | null;
  isOpenSource?: boolean | null;
  holderCount?: number | null;
  top10ConcentrationPct?: number | null;
  error?: string;
  checkedAt?: string;
}

export const AuditHistoryLog: React.FC<AuditHistoryLogProps> = ({
  contractAddress,
  ticker,
  tokenName,
  chain,
}) => {
  const [isAuditing, setIsAuditing] = useState(false);
  const [audit, setAudit] = useState<LiveAuditResponse | null>(null);

  const runLiveAudit = useCallback(async () => {
    setIsAuditing(true);
    try {
      const res = await fetch(
        `/api/security/audit?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(contractAddress)}`
      );
      const data = await res.json().catch(() => ({}));
      setAudit({
        auditStatus: data.auditStatus || (res.ok && data.verified ? 'VERIFIED' : 'FAILED'),
        provider: data.provider || 'GoPlus / RugCheck',
        isHoneypot: data.isHoneypot ?? null,
        buyTaxPct: typeof data.buyTaxPct === 'number' ? data.buyTaxPct : null,
        sellTaxPct: typeof data.sellTaxPct === 'number' ? data.sellTaxPct : null,
        isMintable: data.isMintable ?? null,
        isProxy: data.isProxy ?? null,
        isOpenSource: data.isOpenSource ?? null,
        holderCount: typeof data.holderCount === 'number' ? data.holderCount : null,
        top10ConcentrationPct:
          typeof data.top10ConcentrationPct === 'number' ? data.top10ConcentrationPct : null,
        error: data.error,
        checkedAt: data.checkedAt || new Date().toISOString(),
      });
    } catch (err: any) {
      setAudit({
        auditStatus: 'FAILED',
        error: err?.message || 'Unable to reach /api/security/audit.',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setIsAuditing(false);
    }
  }, [chain, contractAddress]);

  useEffect(() => {
    if (contractAddress) {
      runLiveAudit();
    }
  }, [contractAddress, runLiveAudit]);

  const isVerifiedSafe =
    audit?.auditStatus === 'VERIFIED' && audit?.isHoneypot === false;

  return (
    <div id={`audit-history-panel-${ticker.toLowerCase()}`} className="bg-[#0C0C0C] border border-[#262626] p-3 sm:p-4 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E1E1E]">
        <div className="flex items-center space-x-2">
          <div
            className={`w-7 h-7 border flex items-center justify-center ${
              isVerifiedSafe
                ? 'bg-[#00FF41]/10 border-[#00FF41]/30 text-[#00FF41]'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
            }`}
          >
            {isVerifiedSafe ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h4 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                Live Contract Security Telemetry ({tokenName})
              </h4>
              <span
                className={`text-[9px] px-1.5 py-0.5 border font-bold ${
                  isVerifiedSafe
                    ? 'bg-[#00FF41]/10 text-[#00FF41] border-[#00FF41]/30'
                    : 'bg-red-500/10 text-red-400 border-red-500/30'
                }`}
              >
                {audit ? audit.auditStatus : 'CHECKING'}
              </span>
            </div>
            <p className="text-[10px] text-gray-500">
              Live fail-closed query via /api/security/audit ({chain}: {contractAddress.slice(0, 10)}...)
            </p>
          </div>
        </div>

        <button
          id={`btn-reaudit-${ticker}`}
          type="button"
          onClick={runLiveAudit}
          disabled={isAuditing}
          className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] text-gray-300 hover:text-white text-[10px] flex items-center space-x-1 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isAuditing ? 'animate-spin text-[#00FF41]' : 'text-gray-400'}`} />
          <span>{isAuditing ? 'AUDITING...' : 'RE-AUDIT LIVE'}</span>
        </button>
      </div>

      {!audit ? (
        <div className="py-6 text-center text-gray-500">Running live contract security check...</div>
      ) : audit.auditStatus !== 'VERIFIED' ? (
        <div className="mt-3 p-3 bg-red-950/20 border border-red-500/40 text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold uppercase">Fail-Closed Block: Contract Audit Unverified</div>
            <p className="text-[11px] text-gray-300">
              {audit.error || 'GoPlus/RugCheck returned incomplete security telemetry. Synthetic audit history is disabled.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">HONEYPOT CHECK</div>
            <div className={`font-bold text-sm mt-0.5 ${audit.isHoneypot ? 'text-red-400' : 'text-[#00FF41]'}`}>
              {audit.isHoneypot ? 'HONEYPOT DETECTED' : 'NON-HONEYPOT'}
            </div>
          </div>
          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">BUY / SELL TAX</div>
            <div className="text-white font-bold text-sm mt-0.5">
              {audit.buyTaxPct !== null ? `${audit.buyTaxPct.toFixed(2)}%` : 'Unverified'} /{' '}
              {audit.sellTaxPct !== null ? `${audit.sellTaxPct.toFixed(2)}%` : 'Unverified'}
            </div>
          </div>
          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">MINT / PROXY</div>
            <div className="text-white font-bold text-sm mt-0.5">
              {audit.isMintable === null ? 'Unverified' : audit.isMintable ? 'Mintable' : 'Fixed'} /{' '}
              {audit.isProxy === null ? 'Unverified' : audit.isProxy ? 'Proxy' : 'Standard'}
            </div>
          </div>
          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">PROVIDER / UTC</div>
            <div className="text-[#D4AF37] font-bold text-xs mt-0.5 truncate">{audit.provider}</div>
            <div className="text-[9px] text-gray-500">{audit.checkedAt?.slice(11, 19)} UTC</div>
          </div>
        </div>
      )}
    </div>
  );
};
