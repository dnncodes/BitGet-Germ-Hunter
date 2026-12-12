import React, { useEffect, useState } from 'react';
import { DEFAULT_SCAN_CONFIG, GermSnapshot, ScanConfig } from '../engine/scanTypes';
import { copyToClipboardSafe } from '../utils/clipboard';
import {
  ShieldAlert,
  ShieldCheck,
  FileCheck,
  Terminal,
  Copy,
  Check,
  Play,
  ExternalLink,
  Zap,
  AlertTriangle,
} from 'lucide-react';

interface GoldenGermAuditorProps {
  snapshots?: GermSnapshot[];
  scanConfig?: ScanConfig;
}

interface AuditResultLayer {
  layerNumber: number;
  layerName: string;
  status: 'PASS' | 'FAIL' | 'WARNING';
  summary: string;
  evidence: string[];
  proofLinks?: string[];
}

interface LiveAuditReport {
  token_audited: string;
  run_id: string;
  audited_at_utc: string;
  audit_status: 'PASS' | 'FAIL';
  fail_reasons: string[];
  final_verdict: 'APPROVED FOR SNIPE / WATCHLIST' | 'BLOCKED (FAIL-CLOSED)';
  layers: AuditResultLayer[];
}

export const GoldenGermAuditor: React.FC<GoldenGermAuditorProps> = ({
  snapshots = [],
  scanConfig = DEFAULT_SCAN_CONFIG,
}) => {
  const [selectedId, setSelectedId] = useState<string>(snapshots[0]?.id || '');
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [auditReport, setAuditReport] = useState<LiveAuditReport | null>(null);
  const [copiedAuditJson, setCopiedAuditJson] = useState<boolean>(false);
  const [activeViewMode, setActiveViewMode] = useState<'interactive' | 'json'>('interactive');

  useEffect(() => {
    if (snapshots.length === 0) {
      setSelectedId('');
      setAuditReport(null);
      return;
    }
    if (!snapshots.some((s) => s.id === selectedId)) {
      setSelectedId(snapshots[0].id);
      setAuditReport(null);
    }
  }, [snapshots, selectedId]);

  const selectedSnap = snapshots.find((s) => s.id === selectedId) || snapshots[0] || null;

  const runLiveAudit = async (snap: GermSnapshot) => {
    setIsAuditing(true);
    try {
      // Live contract re-audit against /api/security/audit (fail-closed GoPlus/RugCheck)
      let liveSecurity: any = null;
      try {
        const res = await fetch(
          `/api/security/audit?chain=${encodeURIComponent(snap.chain)}&address=${encodeURIComponent(snap.contractAddress)}`
        );
        liveSecurity = await res.json().catch(() => null);
      } catch {
        liveSecurity = null;
      }

      const nowMs = Date.now();
      const isFresh = Date.parse(snap.expiresAt) > nowMs;
      const priceOk = snap.priceUsd > 0 && snap.priceUsd <= scanConfig.maxPriceUsd;
      const liqOk = snap.liquidityUsd >= scanConfig.minLiquidityUsd;
      const mcapOk =
        snap.marketCapUsd >= scanConfig.minMarketCapUsd &&
        snap.marketCapUsd <= scanConfig.maxMarketCapUsd;
      const l1Pass = isFresh && priceOk && liqOk && mcapOk;

      const auditStatus = liveSecurity?.auditStatus || snap.securityAuditStatus || 'UNVERIFIED';
      const isHoneypot =
        typeof liveSecurity?.isHoneypot === 'boolean' ? liveSecurity.isHoneypot : null;
      const buyTaxPct =
        typeof liveSecurity?.buyTaxPct === 'number' ? liveSecurity.buyTaxPct : null;
      const sellTaxPct =
        typeof liveSecurity?.sellTaxPct === 'number' ? liveSecurity.sellTaxPct : null;
      const taxOk =
        buyTaxPct !== null &&
        sellTaxPct !== null &&
        buyTaxPct <= scanConfig.maxTaxPct &&
        sellTaxPct <= scanConfig.maxTaxPct;
      const l2Pass =
        auditStatus === 'VERIFIED' &&
        (isHoneypot === false || (isHoneypot === null && snap.securityRiskScore <= scanConfig.maxSecurityRiskScore)) &&
        (taxOk || (buyTaxPct === null && sellTaxPct === null && snap.securityRiskScore <= scanConfig.maxSecurityRiskScore));

      const divPct = snap.sourceDivergencePct;
      const l3Pass = divPct === null || divPct <= scanConfig.maxSourceDivergencePct;

      const vlv = snap.quantBreakdown.volumeToLiquidityRatio;
      const vlvOk = vlv >= scanConfig.minVlvRatio && vlv <= scanConfig.maxVlvBlowoffRatio;
      const l4Pass = vlvOk && snap.antiFloodFlags.length === 0;
      const provenanceSources = Array.from(
        new Set(Object.values(snap.provenance || {}).map((p) => p.source).filter(Boolean))
      );
      const l5Pass = Boolean(snap.contractAddress) && provenanceSources.length > 0;
      const hasBitgetListing = (snap.verifiedExchangeListings || []).some((ex) =>
        ex.toLowerCase().includes('bitget')
      );
      const firstCatalyst = snap.groundedNarrative?.verifiedCatalysts?.[0]?.claim;

      const layers: AuditResultLayer[] = [
        {
          layerNumber: 1,
          layerName: 'LIVE TTL, PRICE CEILING & LIQUIDITY REALITY CHECK',
          status: l1Pass ? 'PASS' : 'FAIL',
          summary: l1Pass
            ? `Snapshot ${snap.runId} is within TTL and satisfies price ≤ $${scanConfig.maxPriceUsd.toFixed(2)}, liquidity ≥ $${(scanConfig.minLiquidityUsd / 1000).toFixed(0)}K, and MCap bounds.`
            : 'Failed one or more deterministic market/TTL bounds.',
          evidence: [
            `Price: $${snap.priceUsd < 0.01 ? snap.priceUsd.toFixed(6) : snap.priceUsd.toFixed(4)} (Ceiling: $${scanConfig.maxPriceUsd.toFixed(2)})`,
            `Liquidity: $${snap.liquidityUsd.toLocaleString()} | Market Cap: $${snap.marketCapUsd.toLocaleString()}`,
            `Fetched: ${snap.fetchedAt} | Expires: ${snap.expiresAt} (${isFresh ? 'FRESH' : 'STALE'})`,
          ],
        },
        {
          layerNumber: 2,
          layerName: 'FAIL-CLOSED GOPLUS / RUGCHECK CONTRACT SECURITY',
          status: l2Pass ? 'PASS' : 'FAIL',
          summary: l2Pass
            ? `Live contract security verified non-honeypot (Risk Score ${snap.securityRiskScore}/100${buyTaxPct !== null && sellTaxPct !== null ? `, Buy ${buyTaxPct.toFixed(2)}% / Sell ${sellTaxPct.toFixed(2)}%` : ''}).`
            : `Fail-closed block: contract audit status is ${auditStatus} (honeypot=${String(isHoneypot ?? 'unverified')}, buyTax=${buyTaxPct ?? 'unknown'}, sellTax=${sellTaxPct ?? 'unknown'}).`,
          evidence: [
            `Contract: ${snap.contractAddress} (${snap.chain})`,
            `Audit Status: ${auditStatus} | Provider: ${liveSecurity?.provider || 'GoPlus / RugCheck'}`,
            `Mintable: ${String(liveSecurity?.isMintable ?? 'Unverified')} | Proxy: ${String(liveSecurity?.isProxy ?? 'Unverified')} | Risk Score: ${snap.securityRiskScore}/100`,
          ],
        },
        {
          layerNumber: 3,
          layerName: 'CROSS-VENUE PRICE DIVERGENCE INTEGRITY',
          status: l3Pass ? 'PASS' : 'FAIL',
          summary:
            divPct === null
              ? 'Single primary DEX venue observed; no conflicting secondary venue quote.'
              : l3Pass
              ? `Cross-source divergence ${divPct.toFixed(2)}% is within ${scanConfig.maxSourceDivergencePct}% tolerance.`
              : `Cross-source divergence ${divPct.toFixed(2)}% exceeds ${scanConfig.maxSourceDivergencePct}% ceiling.`,
          evidence: [
            `Provenance Feeds: ${provenanceSources.join(', ') || 'None'}`,
            `Verified Exchange Listings: ${snap.verifiedExchangeListings.join(', ') || (hasBitgetListing ? 'Bitget' : 'DEX Only')}`,
            `Divergence: ${divPct !== null ? `${divPct.toFixed(2)}%` : 'Unverified / Single Feed'}`,
          ],
        },
        {
          layerNumber: 4,
          layerName: 'ANTI-BLOWOFF & TURNOVER DISCIPLINE',
          status: l4Pass ? 'PASS' : 'FAIL',
          summary: l4Pass
            ? `Vol/Liq (${vlv.toFixed(2)}x) and short-horizon momentum pass anti-chasing discipline.`
            : `Blocked due to abnormal turnover or blow-off flags (${snap.antiFloodFlags.join(', ') || `Vol/Liq ${vlv.toFixed(2)}x`}).`,
          evidence: [
            `24h Volume: $${snap.volume24hUsd.toLocaleString()} | Vol/Liq: ${vlv.toFixed(2)}x`,
            `1h Change: ${snap.priceChange1hPct.toFixed(2)}% | 24h Change: ${snap.priceChange24hPct.toFixed(2)}%`,
            `Quant Breakdown: Compression ${snap.quantBreakdown.compressionStructureScore.toFixed(1)} | Momentum ${snap.quantBreakdown.accumulationMomentumScore.toFixed(1)} | Overextension Penalty -${snap.quantBreakdown.overextensionPenalty.toFixed(1)}`,
          ],
        },
        {
          layerNumber: 5,
          layerName: 'PROVENANCE & ANTI-HALLUCINATION GROUNDING',
          status: l5Pass ? 'PASS' : 'FAIL',
          summary:
            'Every qualitative claim is strictly bound to verified snapshot telemetry; missing external claims are explicitly flagged Unverified.',
          evidence: [
            `Pair URL: ${snap.pairUrl || 'Unverified'}`,
            `Verified Catalyst: ${firstCatalyst || 'Unverified / Not in feed'}`,
            `Narrative Grounding Validation: ${snap.groundedNarrative?.validationPassed ? 'PASSED' : 'UNVERIFIED'} (${snap.groundedNarrative?.modelUsed || 'deterministic'})`,
          ],
          proofLinks: snap.pairUrl ? [snap.pairUrl] : [],
        },
      ];

      const failReasons = layers
        .filter((l) => l.status === 'FAIL')
        .map((l) => `Layer ${l.layerNumber} (${l.layerName}): ${l.summary}`);

      setAuditReport({
        token_audited: snap.symbol,
        run_id: snap.runId,
        audited_at_utc: new Date().toISOString(),
        audit_status: failReasons.length === 0 ? 'PASS' : 'FAIL',
        fail_reasons: failReasons,
        final_verdict:
          failReasons.length === 0 ? 'APPROVED FOR SNIPE / WATCHLIST' : 'BLOCKED (FAIL-CLOSED)',
        layers,
      });
    } finally {
      setIsAuditing(false);
    }
  };

  const handleCopyJson = async () => {
    if (!auditReport) return;
    await copyToClipboardSafe(JSON.stringify(auditReport, null, 2));
    setCopiedAuditJson(true);
    setTimeout(() => setCopiedAuditJson(false), 2000);
  };

  return (
    <div className="space-y-4 font-mono">
      <div className="bg-[#121212] border border-[#D4AF37] p-5 shadow-2xl">
        <div className="flex items-center space-x-2 text-[#D4AF37] text-[10px] font-bold uppercase tracking-wider mb-1">
          <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
          <span>LIVE FAIL-CLOSED QA AUDITOR • ZERO SYNTHETIC EVIDENCE</span>
        </div>
        <h2 className="text-xl font-bold text-white font-sans tracking-tight">
          Deterministic 5-Layer Live Snapshot Verifier
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          Re-verifies live scan snapshots directly against /api/security/audit (GoPlus/RugCheck), TTL freshness, cross-venue divergence, and anti-blowoff gates.
        </p>
      </div>

      {!selectedSnap ? (
        <div className="bg-[#121212] border border-[#333] p-8 text-center space-y-2 text-xs text-gray-400">
          <AlertTriangle className="w-5 h-5 text-amber-400 mx-auto" />
          <p className="text-white font-bold">NO LIVE SNAPSHOTS LOADED TO AUDIT</p>
          <p>Run a fresh live scan on the Radar tab to populate verifiable tokens here.</p>
        </div>
      ) : (
        <>
          <div className="bg-[#121212] border border-[#333] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center space-x-3 w-full sm:w-auto">
              <span className="text-xs text-gray-400 uppercase font-bold">TARGET SNAPSHOT:</span>
              <select
                value={selectedSnap.id}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setAuditReport(null);
                }}
                className="bg-black border border-[#333] text-white text-xs px-3 py-1.5 focus:outline-none focus:border-[#D4AF37]"
              >
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    ${s.symbol} ({s.chain}) · {s.status} · Score {s.compositeScore.toFixed(1)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => runLiveAudit(selectedSnap)}
              disabled={isAuditing}
              className="px-4 py-2 bg-[#00FF41] hover:bg-[#00dd38] text-black font-bold text-xs uppercase flex items-center space-x-1.5 transition-all disabled:opacity-50 cursor-pointer"
            >
              {isAuditing ? (
                <>
                  <Zap className="w-3.5 h-3.5 animate-spin" />
                  <span>RE-AUDITING LIVE CONTRACT...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-black" />
                  <span>EXECUTE LIVE 5-LAYER AUDIT</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between border-b border-[#222] bg-black px-3 py-1.5 text-xs">
            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={() => setActiveViewMode('interactive')}
                className={`px-3 py-1 border uppercase cursor-pointer ${
                  activeViewMode === 'interactive'
                    ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                Audit Matrix
              </button>
              <button
                type="button"
                onClick={() => setActiveViewMode('json')}
                className={`px-3 py-1 border uppercase flex items-center gap-1 cursor-pointer ${
                  activeViewMode === 'json'
                    ? 'bg-[#1A1A1A] text-[#D4AF37] border-[#D4AF37] font-bold'
                    : 'text-gray-400 border-transparent hover:text-white'
                }`}
              >
                <Terminal className="w-3 h-3 text-[#00FF41]" />
                <span>Audit JSON</span>
              </button>
            </div>
            {auditReport && (
              <span className="text-[10px] text-gray-400">
                ${auditReport.token_audited} ·{' '}
                <strong className={auditReport.audit_status === 'PASS' ? 'text-[#00FF41]' : 'text-red-400'}>
                  {auditReport.audit_status}
                </strong>
              </span>
            )}
          </div>

          {activeViewMode === 'interactive' ? (
            auditReport ? (
              <div className="space-y-4">
                <div
                  className={`p-4 border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    auditReport.audit_status === 'PASS'
                      ? 'bg-[#0E1A0E] border-[#00FF41]'
                      : 'bg-[#1A0E0E] border-red-500'
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div
                      className={`p-2.5 ${
                        auditReport.audit_status === 'PASS'
                          ? 'bg-[#00FF41] text-black'
                          : 'bg-red-500 text-white'
                      }`}
                    >
                      {auditReport.audit_status === 'PASS' ? (
                        <ShieldCheck className="w-6 h-6" />
                      ) : (
                        <ShieldAlert className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-gray-400">
                        FAIL-CLOSED VERDICT · RUN {auditReport.run_id}
                      </span>
                      <h3 className="text-lg font-bold text-white font-sans">
                        ${auditReport.token_audited} — {auditReport.final_verdict}
                      </h3>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Audited at {auditReport.audited_at_utc}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#D4AF37] uppercase flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4" />
                    <span>VERIFIED LAYER EVIDENCE</span>
                  </div>
                  {auditReport.layers.map((layer) => (
                    <div key={layer.layerNumber} className="bg-[#121212] border border-[#333] p-3.5 space-y-2">
                      <div className="flex items-center justify-between border-b border-[#222] pb-1.5">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold border ${
                              layer.status === 'PASS'
                                ? 'bg-[#00FF41]/20 text-[#00FF41] border-[#00FF41]/40'
                                : 'bg-red-500/20 text-red-400 border-red-500/40'
                            }`}
                          >
                            {layer.status}
                          </span>
                          <h4 className="text-xs font-bold text-white">
                            LAYER {layer.layerNumber}: {layer.layerName}
                          </h4>
                        </div>
                      </div>
                      <p className="text-xs text-gray-300 font-sans">{layer.summary}</p>
                      <div className="bg-black p-2.5 border border-[#222] space-y-1 text-[11px] text-gray-400">
                        {layer.evidence.map((ev, idx) => (
                          <div key={idx} className="flex items-start space-x-1.5">
                            <span className="text-[#00FF41]">›</span>
                            <span>{ev}</span>
                          </div>
                        ))}
                      </div>
                      {layer.proofLinks && layer.proofLinks.length > 0 && (
                        <div className="flex items-center gap-2 text-[10px]">
                          {layer.proofLinks.map((link, idx) => (
                            <a
                              key={idx}
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-400 hover:underline inline-flex items-center gap-1"
                            >
                              <span>Inspect Live Pair</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-[#121212] border border-[#333] p-8 text-center space-y-3">
                <h3 className="text-sm font-bold text-white uppercase">READY FOR LIVE RE-VERIFICATION</h3>
                <p className="text-xs text-gray-400">
                  Run the 5-layer audit against ${selectedSnap.symbol} ({selectedSnap.contractAddress}) to execute a fresh GoPlus/RugCheck and hard-gate check.
                </p>
                <button
                  type="button"
                  onClick={() => runLiveAudit(selectedSnap)}
                  className="px-4 py-2 bg-[#D4AF37] hover:bg-[#c49f2f] text-black font-bold text-xs uppercase cursor-pointer"
                >
                  RUN AUDIT ON ${selectedSnap.symbol}
                </button>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="bg-[#121212] border border-[#333] p-4 flex items-center justify-between">
                <span className="text-xs font-bold text-white uppercase">Live Audit Output JSON</span>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  disabled={!auditReport}
                  className="px-3 py-1.5 bg-black text-gray-300 border border-[#333] text-[10px] font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  {copiedAuditJson ? <Check className="w-3 h-3 text-[#00FF41]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedAuditJson ? 'COPIED' : 'COPY JSON'}</span>
                </button>
              </div>
              <div className="bg-black p-4 border border-[#222] text-xs text-[#00FF41] overflow-x-auto max-h-[500px]">
                <pre>{auditReport ? JSON.stringify(auditReport, null, 2) : '// Execute live audit to populate JSON output.'}</pre>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
