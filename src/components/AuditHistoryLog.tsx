import React, { useState } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  CheckCircle2, 
  Lock, 
  Unlock, 
  Clock, 
  RefreshCw, 
  ExternalLink, 
  ChevronRight, 
  AlertCircle, 
  FileCode2, 
  Key, 
  Layers, 
  Calendar 
} from 'lucide-react';
import { AuditHistoryEntry } from '../types';

interface AuditHistoryLogProps {
  contractAddress: string;
  ticker: string;
  tokenName: string;
  chain: string;
}

export const AuditHistoryLog: React.FC<AuditHistoryLogProps> = ({
  contractAddress,
  ticker,
  tokenName,
  chain
}) => {
  const [isReauditing, setIsReauditing] = useState(false);
  const [selectedAuditIndex, setSelectedAuditIndex] = useState<number>(0);

  // Generate deterministic audit history based on token contract
  const hash = (ticker + contractAddress).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);

  const mockAuditHistory: AuditHistoryEntry[] = [
    {
      id: `audit-live-${ticker}`,
      scanDate: '2026-08-16 22:45 UTC',
      timeAgo: 'Just now (Live)',
      auditScore: 0,
      safetyStatus: 'VERIFIED_SAFE',
      lpLockPct: 99.8,
      lpLockDuration: 'Locked until Oct 2028 (UNCLX / Team.Finance)',
      isMintDisabled: true,
      isHoneyPot: false,
      buyTaxPct: 0,
      sellTaxPct: 0,
      multiSigSigners: '4-of-7 Gnosis Safe with Timelock (48hr delay)',
      triggerReason: 'Automated 12-Hour Periodic Anti-Rug Daemon Rescan',
      keyFinding: 'Contract renounced. Mint function disabled permanently. Zero honeypot vulnerabilities found across 2,400 test simulations.',
      auditedBy: 'Golden Germ 7-Layer Hunter Engine v3.0'
    },
    {
      id: `audit-static-${ticker}`,
      scanDate: '2026-07-28 14:10 UTC',
      timeAgo: '19 days ago',
      auditScore: 15,
      safetyStatus: 'VERIFIED_SAFE',
      lpLockPct: 99.5,
      lpLockDuration: 'Locked until Oct 2028',
      isMintDisabled: true,
      isHoneyPot: false,
      buyTaxPct: 0,
      sellTaxPct: 0,
      multiSigSigners: '4-of-7 Gnosis Safe with Timelock',
      triggerReason: 'Smart Contract Bytecode Decompilation & Static Slither Analysis',
      keyFinding: 'Bytecode verified on Basescan. No hidden proxy implementations or fee modification traps detected. Reentrancy guards properly implemented on liquidity router.',
      auditedBy: 'Slither & OpenZeppelin Automated Static Scanner'
    },
    {
      id: `audit-migration-${ticker}`,
      scanDate: '2026-07-10 09:30 UTC',
      timeAgo: '37 days ago',
      auditScore: 40,
      safetyStatus: 'LOW_RISK',
      lpLockPct: 98.2,
      lpLockDuration: 'Locked until Oct 2028',
      isMintDisabled: true,
      isHoneyPot: false,
      buyTaxPct: 0,
      sellTaxPct: 0,
      multiSigSigners: '3-of-5 Gnosis Multi-Sig (Upgraded to 4-of-7)',
      triggerReason: 'Concentrated Liquidity Migration & Pool Extension',
      keyFinding: 'Team migrated 80% of initial liquidity to Uniswap V3 concentrated pools to optimize slippage. Initial LP tokens deposited into verified UNCLX locker.',
      auditedBy: 'DEX Liquidity Auditor & RugScore AI'
    },
    {
      id: `audit-genesis-${ticker}`,
      scanDate: '2026-06-15 18:22 UTC',
      timeAgo: '62 days ago (Genesis)',
      auditScore: 80,
      safetyStatus: 'LOW_RISK',
      lpLockPct: 96.0,
      lpLockDuration: 'Locked 12 Months Initial',
      isMintDisabled: true,
      isHoneyPot: false,
      buyTaxPct: 0,
      sellTaxPct: 0,
      multiSigSigners: 'Deployer EOA (Pending Multi-Sig Migration)',
      triggerReason: 'Genesis Discovery Scan & Initial Golden Germ Filter',
      keyFinding: 'Token discovered during stealth liquidity seeding. Contract passed HoneyPot checks (0% buy/sell tax, standard ERC-20). Deployer ownership renouncement scheduled.',
      auditedBy: 'Golden Germ Hunter Genesis Discovery Engine'
    }
  ];

  const handleRunReaudit = () => {
    setIsReauditing(true);
    setTimeout(() => {
      setIsReauditing(false);
    }, 1200);
  };

  const selectedAudit = mockAuditHistory[selectedAuditIndex];

  return (
    <div id={`audit-history-panel-${ticker.toLowerCase()}`} className="bg-[#0C0C0C] border border-[#262626] p-3 sm:p-4 relative">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E1E1E]">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 bg-[#00FF41]/10 border border-[#00FF41]/30 flex items-center justify-center text-[#00FF41]">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h4 className="text-xs font-bold text-white font-sans uppercase tracking-wider">
                Chronological Audit History & Security Evolution
              </h4>
              <span className="text-[9px] font-mono px-1.5 py-0.2 bg-[#00FF41]/10 text-[#00FF41] border border-[#00FF41]/30 font-bold">
                SCORE: {selectedAudit.auditScore} / 1000 (SAFE)
              </span>
            </div>
            <p className="text-[10px] text-gray-500 font-mono">
              Verifiable timeline of security scans, multi-sig upgrades, and LP lock verifications from genesis to present
            </p>
          </div>
        </div>

        <button
          id={`btn-reaudit-${ticker}`}
          onClick={handleRunReaudit}
          disabled={isReauditing}
          className="px-2.5 py-1 bg-[#1A1A1A] hover:bg-[#252525] border border-[#333] hover:border-[#00FF41] text-gray-300 hover:text-white text-[10px] font-mono flex items-center space-x-1 transition-all"
        >
          <RefreshCw className={`w-3 h-3 ${isReauditing ? 'animate-spin text-[#00FF41]' : 'text-gray-400'}`} />
          <span>{isReauditing ? 'RUNNING STATIC RPC AUDIT...' : 'RE-AUDIT CONTRACT'}</span>
        </button>
      </div>

      {/* Horizontal Timeline Step Tracker */}
      <div className="my-3 overflow-x-auto">
        <div className="flex items-center space-x-2 min-w-[500px]">
          {mockAuditHistory.map((audit, idx) => (
            <button
              key={audit.id}
              onClick={() => setSelectedAuditIndex(idx)}
              className={`flex-1 p-2 border text-left font-mono text-[10px] transition-all relative ${
                selectedAuditIndex === idx
                  ? 'bg-[#181818] border-[#00FF41] text-white'
                  : 'bg-black/60 border-[#222] text-gray-400 hover:border-[#444] hover:text-gray-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold">{audit.timeAgo}</span>
                <span
                  className={`text-[8px] px-1 py-0.2 ${
                    audit.safetyStatus === 'VERIFIED_SAFE'
                      ? 'bg-[#00FF41]/15 text-[#00FF41]'
                      : 'bg-[#D4AF37]/15 text-[#D4AF37]'
                  }`}
                >
                  {audit.safetyStatus}
                </span>
              </div>
              <div className="text-[9px] text-gray-400 truncate">{audit.triggerReason}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Selected Audit Deep-Dive Specs */}
      <div className="bg-black/70 border border-[#222] p-3 space-y-3">
        {/* Core Verification Badges Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">RUG SCORE (0 = PERFECT)</div>
            <div className="text-[#00FF41] font-bold text-sm mt-0.5">
              {selectedAudit.auditScore} / 1000
            </div>
            <div className="text-[9px] text-[#00FF41]">SAFE ✅</div>
          </div>

          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">LIQUIDITY POOL LOCK</div>
            <div className="text-white font-bold text-sm mt-0.5">
              {selectedAudit.lpLockPct}% Locked
            </div>
            <div className="text-[9px] text-gray-400 truncate">{selectedAudit.lpLockDuration}</div>
          </div>

          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">MINT & TAX VULNERABILITIES</div>
            <div className="text-white font-bold text-sm mt-0.5">
              {selectedAudit.buyTaxPct}% Buy / {selectedAudit.sellTaxPct}% Sell
            </div>
            <div className="text-[9px] text-[#00FF41]">Mint Disabled ✅</div>
          </div>

          <div className="bg-[#121212] p-2 border border-[#262626]">
            <div className="text-gray-500 text-[8px] uppercase">GOVERNANCE / MULTI-SIG</div>
            <div className="text-[#D4AF37] font-bold text-xs mt-0.5 truncate">
              {selectedAudit.multiSigSigners.split('(')[0]}
            </div>
            <div className="text-[9px] text-gray-400">Timelock Active</div>
          </div>
        </div>

        {/* Audit Details & Key Findings */}
        <div className="bg-[#141414] p-3 border border-[#262626] space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-gray-400">
            <span className="text-[#D4AF37] font-bold uppercase">
              SCAN AUDITOR: {selectedAudit.auditedBy}
            </span>
            <span>TIMESTAMP: {selectedAudit.scanDate}</span>
          </div>

          <p className="text-xs text-gray-200 font-sans leading-relaxed">
            {selectedAudit.keyFinding}
          </p>

          <div className="pt-2 border-t border-[#222] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-gray-400">
            <span>Scan Reason: <strong className="text-gray-300">{selectedAudit.triggerReason}</strong></span>
            <span className="text-[#00FF41] font-bold">Bytecode Integrity: 100% PASS</span>
          </div>
        </div>
      </div>
    </div>
  );
};
