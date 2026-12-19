# Golden Germ Hunter v3.2: Institutional Audit

Scope: scanner ingestion (`src/server/liveScanWorker.ts`, `src/server/goPlusService.ts`, `src/data/*`), quant and gate engine (`src/engine/quantEngine.ts`, `src/engine/scanTypes.ts`), scoring (`src/scoring/arrs.ts`), risk and execution path (`server.ts` order route, `src/server/riskStore.ts`), and the UI threshold text.

Line numbers refer to `main` before this branch. Items marked **UNVERIFIED / MISSING** could not be checked from code alone and need live data or a spec.

## 1. Executive readiness verdict

| Dimension | Score (0-100) |
|---|---|
| Production deployment (scanner and risk path) | **25** |
| Investor fundability | **15** |

Biggest blocker: the scanner ranks tokens with composite scores that don't reflect data quality. A missing or failed security audit, a fallback volatility, or a ticker-only CEX match all produce numbers that look like verified signals.

Live order placement is disabled (`server.ts`, `TRUSTED_RISK_STORE_REQUIRED`). The score above applies to the scanner, not to execution.

## 2. Critical bug and hallucination matrix

| ID | Sev | Layer | Exact flaw / evidence | Impact | Exact fix | Status |
|---|---|---|---|---|---|---|
| P0-1 | P0 | Ingestion / venue match | `liveScanWorker.ts:318-323` keys Bitget prices by base symbol only. `:468` looks them up by the DEX token's ticker, and `:550` sets `verifiedExchangeListings: ['Bitget']`. | A different token with the same ticker is shown as listed on Bitget, gets the 0.14 bonus in `quantEngine.ts:832`, and is named in narrative text. | Require a verified chain + contract to CEX mapping (`resolveBitgetListing`). Ticker alone never matches. | **Fixed** (no mapping source exists yet, so no listing is claimed) |
| P0-2 | P0 | Scoring | `quantEngine.ts:1085-1091` computes `compositeScore` for every status, including `DISQUALIFIED`. Qual score starts at a neutral `50` (`:1056`, `:1067`). | Disqualified tokens carry scores of 69-80 (per the brief's observation). Missing data does not reduce the score. | `applyCompositeCompletenessCap`: DISQUALIFIED → 0; any unverified GoPlus, volatility or regression input → cap at 49. | **Fixed** |
| P0-3 | P0 | Quant / risk | `quantEngine.ts:134-150` builds a fallback volatility with floors (`6.0`, clamp `4.0`) and sets `verified: false`. `computeStructuralTradePlan` (`:291-296`) uses it anyway to set the stop, and `:332` uses it for TP targets. | A fallback estimate sets stop-loss and targets for tokens with no OHLCV bars. | Unverified volatility cannot tighten the stop or shape targets. The stop falls back to `maxStopCap`. | **Fixed** |
| P0-4 | P0 | Ingestion / security | `liveScanWorker.ts:545` sets `securityRiskScore = 100` when GoPlus is unavailable. `quantEngine.ts:625-627` disqualifies any token at or above `maxSecurityRiskScore = 60` (`scanTypes.ts:93`). `goPlusService.ts:196-220` fails closed with no retry, no circuit breaker, no second provider. | One GoPlus outage disqualifies the whole universe. | Per-token `AUDIT_PENDING` state, retry with backoff, circuit breaker, and a second provider (TokenSniffer or RugCheck). This is a policy decision (see section 5). | Open |
| P0-5 | P0 | Risk sizing | `BitgetQuantSniperConsole.tsx:98` sets `winProbability` to a fixed `0.48`. `quantEngine.ts:439` sets the payoff ratio to `2.0` when none is given. | Kelly sizing rests on a win rate that was never measured. The default is not evidence. | Derive `p` from post-mortem outcome data with a minimum sample size. Until then, refuse to size from Kelly. | Open. Blocks live trading. |
| P1-1 | P1 | Ingestion | `quantEngine.ts:827`: `safeMcap = marketCapUsd \|\| fdvUsd \|\| liquidityUsd * 2`. | A market cap is invented as twice the liquidity when both are missing. It feeds the valuation score (`:879-881`). | Use `null` and mark the valuation factor unverified. | Open |
| P1-2 | P1 | Quant | `quantEngine.ts:828`: `safeFdv = max(safeMcap, fdv)`. | Feed anomalies where FDV < MCap are silently clamped, not flagged. | Flag `FDV_BELOW_MCAP` as a data-quality issue and exclude the token from ranking. | Open |
| P1-3 | P1 | Quant | `quantEngine.ts:220-226`: regime labels use fixed slope cut-offs (`0.0005`, `0.0015`, `0.008`) with no R², t-statistic or p-value. `:170`: fit runs from `n >= 4`, while the brief asks for `n >= 12`. | `BULLISH_COIL` and `BULLISH_TREND` are assigned from noise. | Require `n >= 12` and R² and t-stat thresholds before a trend label. Otherwise return `FLAT_CONSOLIDATION` with `verified: false`. | Open |
| P1-4 | P1 | Quant | `quantEngine.ts:455`: the Kelly formula `f = p - (1-p)/b` is correct. `:454` allows `kappa` up to `1.0` (full Kelly). | Caller can request full Kelly. | Cap `kappa` at `0.25`. | Open |
| P1-5 | P1 | Quant | `computeStructuralTradePlan` (`:277-376`) and `computePositionSizingAndKelly` take no fee, gas or CEX spread input. `:435` uses `feeAndSlippagePct` only in the payoff ratio. | Stops and targets are gross of fees, slippage and gas. The brief's Ethereum swap example (~$4.13) is not modelled. | Add `feeSlipFrac` and `gasUsd` inputs and net them out of TP1 and the risk budget. | Open |
| P1-6 | P1 | Quant | `normalizeInUniverse` (`:808-819`) and the score assembly (`:918-998`) min-max normalise within each scan's pool. | The same token gets a different score when the universe changes. Scores cannot be compared across runs. | Score against fixed reference ranges, and keep the relative score as a display-only field. | Open |
| P1-7 | P1 | Gates | `quantEngine.ts:755`: the VLV blow-off gate fires only when `24h change > 40%`. | A VLV of 59x with a smaller move passes. | Gate on VLV alone above `maxVlvBlowoffRatio`, as watch-only. | Open |
| P1-8 | P1 | UI | `LiveSnapshotStrip.tsx:483`, `TLDRBroadcast.tsx:225`, `BitgetQuantSniperConsole.tsx:668` show `scaledVolatilityPct` as a plain number, even when `verified: false`. | The fallback is displayed as a real figure. | Show `UNVERIFIED` when `verified` is false. | Open |
| P1-9 | P1 | Resilience | No circuit breaker, retry budget or fallback provider found in `goPlusService.ts`, `finnhubService.ts`, `liveScanWorker.ts`, `data/coingecko.ts` (grep for `circuit`/`breaker` returns nothing). | A slow or failing vendor stalls or poisons the whole scan. | Add per-provider breaker and TTL cache (see section 4). | Open |
| P1-10 | P1 | Universe | No asset-class classifier or denylist in `src/` for tokenized equities, wrapped BTC or stablecoins. | Non-target assets reach the gates. Whether they pass depends on live data. | **UNVERIFIED / MISSING**: needs a live scan snapshot to count contamination. Add an explicit asset classifier. | Open |
| P1-11 | P1 | SSOT | Thresholds disagree across the code and the UI. Market-cap ceiling: `scanTypes.ts:82` = $150M, `quantEngine.ts:679` = $150M, but `GoldenGermCard.tsx:408,1189`, `ShareGemModal.tsx:106,567`, `ArchitectureBlueprint.tsx:110,140,142` show $200M, and `GoldenGermCard.tsx:1110` shows $250M. Liquidity floor: `quantEngine.ts:659` = $250K, but `GoldenGermCard.tsx:1122`, `ScanProgressNotification.tsx:51` and `ArchitectureBlueprint.tsx:146` show $500K. | Users see limits the gate does not enforce. | Render every limit from `DEFAULT_SCAN_CONFIG`. Add a test that fails when a hard-coded figure appears in UI text. | Open |
| P2-1 | P2 | Data | `quantEngine.ts:139`: the volatility clamp floor of `4.0` hides an empty series. | Minor, but masks missing data. | Return null instead. | Open |
| P2-2 | P2 | Quant | `quantEngine.ts:161-239`: the 1.5 / 2.0 sigma asymmetry in the bands (`:216-217`) is undocumented. | Band width is not justified. | Document or derive it from residual stats. | Open |

## 3. Mathematical and gate reconciliation

**Log-return volatility (verified correct, `quantEngine.ts:99-131`).**
$$r_t = \ln\!\left(\frac{P_t}{P_{t-1}}\right),\qquad s = \sqrt{\frac{1}{N-1}\sum_t (r_t - \bar r)^2},\qquad \sigma_h = s\,\sqrt{h}\,k_{\text{fat}}$$
Clamp `[0.5%, 250%]`. Requirement that remains open: `N >= 12` log returns before the figure is shown as verified. The current code marks `verified: true` at `N >= 3`.

**OLS (`quantEngine.ts:161-239`).** Slope, intercept, $\sigma_e = \sqrt{SS_{res}/(n-2)}$ and $R^2$ are correct. Missing: the slope's standard error and t-statistic.
$$SE_\beta = \frac{\sigma_e}{\sqrt{S_{xx}}},\qquad t = \frac{\hat\beta}{SE_\beta},\qquad \text{TREND requires } n \ge 12,\; R^2 \ge 0.5,\; |t| \ge 2$$
Otherwise label `FLAT_CONSOLIDATION` with `verified: false`. These thresholds are proposed, not measured. They need calibration on the post-mortem dataset.

**Kelly (`quantEngine.ts:455-459`).**
$$f^* = p - \frac{1-p}{b},\qquad f_{\text{safe}} = \max\!\left(0,\ \kappa f^*\right),\qquad 0.05 \le \kappa \le 0.25$$
Blocked until `p` is measured (P0-5).

**Stop-loss (fixed, `quantEngine.ts:291-296`).**
$$\sigma_{\text{period}} = \begin{cases}\text{clamp}(\sigma_{\text{scaled}}/100,\ 0.02,\ 1.5) & \text{if verified}\\ \text{n/a} & \text{otherwise}\end{cases}$$
$$d_{\text{stop}} = \min\!\left(d_{\text{max}},\ d_{\text{vol}},\ d_{\text{OLS}},\ d_{\text{swing}}\right)$$
Fees and gas are still missing (P1-5). The net form, once they are added, is
$$d_{\text{stop}}^{\text{net}} = d_{\text{stop}} + f_{\text{fee}} + f_{\text{slip}}$$

**Composite (fixed, `quantEngine.ts:1085-1100`).**
$$C = \begin{cases}0 & \text{DISQUALIFIED}\\ \min\!\left(\text{round}(0.75\,Q + 0.25\,\text{Qual}),\ 49\right) & \text{any of GoPlus, volatility, regression unverified}\\ \text{round}(0.75\,Q + 0.25\,\text{Qual}) & \text{otherwise}\end{cases}$$

**SSOT threshold table (proposed).** Source: `DEFAULT_SCAN_CONFIG` in `src/engine/scanTypes.ts:77-102`.

| Limit | Engine value | Where the UI shows it | Action |
|---|---|---|---|
| Market-cap ceiling | $150M (`scanTypes.ts:82`) | $200M, $250M | Render from config |
| Liquidity floor | $250K (`scanTypes.ts:80`) | $500K | Render from config |
| Price ceiling | $1.00 (`scanTypes.ts:79`) | not checked | Render from config |
| Security-risk ceiling | 60 (`scanTypes.ts:93`) | not checked | Render from config |

## 4. Production architecture blueprint

Current flow: DexScreener and Bitget are called directly from `liveScanWorker.ts`, GoPlus is called per token, all within one scan, and each scan's results are scored against that scan's own pool.

Target flow:

1. **Ingestion workers** per provider. Each has a token-bucket rate limiter, a circuit breaker (open after 5 failures in 60 s, half-open after 30 s), exponential backoff with jitter, and a TTL cache (DexScreener pairs 60 s, GoPlus audits 24 h, Bitget tickers 10 s).
2. **Venue resolver**: a verified `(chainId, contractAddress) → cexBase` table. It is the only path to a CEX listing (P0-1).
3. **Waterfall for security**: GoPlus first, then a second provider. A token is `AUDIT_PENDING` until one returns a verified result, and it can't be ranked until then.
4. **Quant engine** as today, with fixed reference ranges in place of per-universe min-max scaling (P1-6).
5. **Snapshot store**: one immutable record per `run_id`, with every outbound Telegram or UI field read from that record. Today the Telegram dedup key includes `runId` (`liveScanWorker.ts:983`), but the payload fields are **UNVERIFIED / MISSING** against a single snapshot.
6. **Fan-out**: the scanner runs once per interval. Users read the latest snapshot from the database, through Postgres (already in place for the risk store) or Redis pub/sub for live updates. Per-user rate limits apply to user actions, not to scanning.

## 5. 30 / 60 / 90 day roadmap

**P0, fix now (days 0-30)**
- Venue resolver with a verified mapping source (P0-1). Shipped as a fail-closed stub.
- Composite cap and zero score for disqualified tokens (P0-2). Shipped.
- Unverified volatility cannot drive the stop (P0-3). Shipped.
- Decision needed: should a GoPlus outage give `AUDIT_PENDING` (not ranked, not disqualified) instead of a disqualification? This is a product decision, not a code bug. P0-4.
- Block Kelly sizing for live trading until `p` is measured (P0-5).

**P1, institutional reliability (days 30-60)**
- Circuit breakers and TTL cache per provider (P1-9).
- Log-return count threshold and OLS significance tests (P1-3).
- Fee and gas netting in the stop and targets (P1-5).
- Remove the market-cap fabrication and the FDV clamp (P1-1, P1-2).
- UI shows `UNVERIFIED` for fallback values (P1-8). Thresholds rendered from config (P1-11).

**P2, investor-ready SaaS and post-mortem proof (days 60-90)**
- Post-mortem tracker: each alert records its snapshot and later price path, so the win rate used for `p` comes from data.
- Asset classifier and denylist with a test set of known equities, wrapped BTC and stablecoins (P1-10). **UNVERIFIED / MISSING** until a live scan is counted.
- Score calibration against fixed reference ranges (P1-6).
- Multi-tenant worker and pub/sub fan-out (section 4).

## 6. Direct code patches (P0 fixes on `audit/p0-fixes`)

1. **P0-3 volatility gate** (`src/engine/quantEngine.ts`, `computeStructuralTradePlan`): an unverified volatility uses `maxStopCap` for the volatility stop and contributes `0` to the target shape. Test: `tests/auditP0.test.ts`, "an unverified fallback volatility cannot tighten the stop-loss".
2. **P0-2 composite cap** (`src/engine/quantEngine.ts`, new `applyCompositeCompletenessCap`, used in `evaluateAndScoreUniverse`): DISQUALIFIED → 0, any unverified critical input → at most 49. Tests: three cases in `tests/auditP0.test.ts`.
3. **P0-1 venue match** (`src/engine/quantEngine.ts`, new `resolveBitgetListing`; `src/server/liveScanWorker.ts` call site): a listing needs a verified `(chain, contract)` mapping. The call site passes an empty mapping, so no listing is claimed for now. Tests: three cases in `tests/auditP0.test.ts`.

Verification: `npx tsc --noEmit` passes. `node --import tsx --test tests/*.test.ts` passes 36 of 36 (28 existing, 8 new). The new tests were written against the fixed code and were not run against the unfixed code, so the claim that they fail before the fix is not yet demonstrated.

## 7. What was not verified

- Universe contamination (P1-10) and the actual share of non-target assets: needs a live scan snapshot.
- Telegram payload binding to a single `run_id` (section 4, item 5): needs a sample payload.
- The brief's specific examples, such as the `$NVDAC` and `$CIRBTC` entries, the `+33,813%` CEX-DEX delta, and the `59.15x` VLV: not found in code, and no live data was available to reproduce them.
- The 0.75 / 0.25 composite weights and all thresholds: they are configured values, not derived or calibrated. Their correctness needs the post-mortem dataset.

## 8. Verification addendum (2026-12-19)

### 8.1 Red-green proof (tests/auditP0.test.ts)
Run on baseline 0075c2b (pre-fix) and on HEAD. Baseline run captured in a temporary worktree, since removed.

| Test | Bug targeted | Baseline 0075c2b result | HEAD result |
|---|---|---|---|
| P0-3 unverified fallback volatility cannot tighten the stop | Fallback 4% vol sets the stop | FAIL `actual: 0.035, expected: 0.15` | PASS |
| P0-3 control: verified low volatility tightens the stop | Over-correction guard | PASS (control) | PASS |
| P0-2 DISQUALIFIED token composite is zero | Composite scored for disqualified tokens | FAIL `actual: 57, expected: 0` | PASS |
| P0-2 live ranking path keeps DISQUALIFIED composite at zero | `applyCompositeRanking` recomputed composite | FAIL `actual: 57, expected: 0` | PASS |
| P0-2 unverified GoPlus caps composite at 49 | No cap on missing GoPlus | FAIL `composite 53 must be capped at 49` | PASS |
| Asset class: observed equity, wrapped BTC, stablecoin excluded | No denylist | FAIL `actual: 'QUALIFIED', expected: 'DISQUALIFIED'` (NVDAC) | PASS |

Not runnable on baseline: tests/auditP0-newapi.test.ts (4 tests) imports `resolveBitgetListing` and `applyCompositeCompletenessCap`, which do not exist on 0075c2b. Those tests show no baseline result. The baseline bug behind the venue tests is shown in live evidence in section 8.2 (CLANKER).

Result on HEAD: tests/auditP0.test.ts 6/6, tests/auditP0-newapi.test.ts 4/4, tests/auditReplay.test.ts 7/7. Full suite 45/45. `tsc --noEmit` clean.

### 8.2 Contamination and Telegram binding
**Step A, fixture replay** (tests/fixtures/audit-replay.json, values from live run run_1797711950313_eea084). Volume and 1h/24h price changes were not captured in the export and are set to neutral values; the fixture's "note" field says so.
- Assertions 1a, 1b (exclusion before ranking): pass. NVDAC, CIRBTC, USDG are excluded by the asset-class denylist; MORPHO by the price ceiling.
- Assertion 2 (ticker collision): pass. AEON (Base contract) has no listing and no divergence check.
- Telegram parity: pass for all 7 tokens (price, liq, mcap, sigma, SL, TP1-3, run_id, clientOid).
- Zero-bar sigma: DRB's fallback volatility is exactly 7.5%, the output of `max(abs1h*sqrt(h)*0.45, abs24h*0.65, 6.0) * 1.25`. Before the fix, Telegram printed "7.5% (est)". Now it prints `UNVERIFIED`.

**Step B, live scans** (in-memory only, no DB or Telegram writes):

| Run | Checkout | Universe | Qualified | Watch | Conflicted | Disqualified | Telegram parity | Notes |
|---|---|---|---|---|---|---|---|---|
| run_1797711950313_eea084 | HEAD (pre-denylist) | 56 | 0 | 1 | 0 | 55 | not run | `ohlcv_candles` DEGRADED 0/14 |
| run_1797712212779_7eabb6 | HEAD (with denylist) | 56 | 0 | 1 | 0 | 55 | not run | `ohlcv_candles` OK 4/14; NVDAC, CIRBTC, USDG DISQUALIFIED |
| run_1797712227797_be5a66 | HEAD (with denylist) | 19 | 0 | 0 | 0 | 19 | 19/19 | PARTIAL run |
| run_1797711959419_f575d5 | 0075c2b baseline | 18 | 0 | 0 | 1 | 17 | not run | 17 DISQUALIFIED with composite > 0; CLANKER claimed Bitget |

Universes differ between runs because discovery is live. Compare per-snapshot invariants, not counts.

Baseline CLANKER evidence (run_1797711959419_f575d5): Solana DEX price 0.00000189, Bitget `CLANKERUSDT` 8.7, ratio ~4.6 million. The baseline matched by ticker, claimed `Bitget` as a listing, and recorded `sourceDivergencePct: 200` (the value is capped). The token was CONFLICTED only because the divergence gate caught it. HEAD claims no listing for it.

Known consequence: with no verified mapping source, the divergence check is off for every token. The scanner now loses that cross-check until a mapping source exists.

### 8.3 New findings from this verification
- **P0 (fixed):** `applyCompositeRanking` in the live path recomputed composite scores and bypassed the P0-2 cap. Found by the red-green run on the live path. Fixed by routing it through `applyCompositeCompletenessCap` (src/engine/groundedNarrative.ts). The cap now lives in src/engine/compositeCap.ts so the two modules do not form a cycle.
- **P1 (fixed):** Outbound Telegram printed the fallback volatility as a number labelled "(est)". Its value is a floor artifact (`6.0 * 1.25 = 7.5`). Now prints `UNVERIFIED`. The UI still shows the number (P1-8, open).
- **P0 (partly fixed):** Asset-class exclusion relied on the price ceiling and GoPlus by accident. Added an explicit contract-address denylist (`EXCLUDED_ASSET_CONTRACTS`) for the three observed cases. This is an observed-case list, not a classifier. Other equities, wrapped assets and stablecoins are not covered.
- **Open:** OHLCV candles were 0/14 in one run and 4/14 in another. Most volatility is UNVERIFIED, so most stops use the maximum cap.
- **Open:** No per-provider circuit breaker exists (P1-9). Not implemented here.
- **Open:** GoPlus outage policy and win-probability calibration (P0-4, P0-5) are product decisions.

### 8.4 What was not verified
- The brief's `+33,797%` figure and `59.15x` VLV were not reproduced. The closest observed evidence is the CLANKER ratio above and the AEON 347x ratio (DEX 0.00004172 vs Bitget 0.01449).
- Volume and 1h/24h price-change inputs for the replay fixture were not captured, so the replay does not test the volume-to-liquidity gate on real values.
- Telegram was not dispatched. Parity was checked on formatter output only, not on delivered messages.
- The UI rendering of the threshold figures (P1-11) was not re-checked in this pass.

### 8.5 Closure of the remaining verification gaps
- **Original eight tests, baseline (0075c2b) vs HEAD.** Vol unverified stop: baseline FAIL `0.035 != 0.15`, HEAD PASS. Vol control: PASS / PASS. DISQUALIFIED composite zero: baseline FAIL `57 != 0`, HEAD PASS. GoPlus cap 49: baseline FAIL `53 > 49`, HEAD PASS. Verified composite unchanged: PASS / PASS (control). Venue ticker-only collision: baseline FAIL, end-to-end through `runLiveScan` with stubbed upstream, `actual ['Bitget'], expected []`, HEAD PASS (tests/auditVenueReplay.test.ts). Venue verified-mapping and other-chain tests call `resolveBitgetListing`, which is absent on the baseline, so they are NOT RUNNABLE there. Their results are HEAD PASS only.
- **Live ranking bypass** (`applyCompositeRanking`) and **asset-class denylist** baseline results are in 8.1.
- **Telegram parity, live.** Final run run_1797712507082_6b4015: 19/19 snapshots match, including the zero-bar sigma label (`UNVERIFIED`, no `(est)`). An earlier run showed a 55/56 result, which was a checker bug: its substring check matched `7.5%` inside a verified sigma such as 17.5%. The check now tests the `(est)` marker and the exact `σ: 7.5%` label. That earlier run's text was not re-inspected.
- **Full suite on HEAD:** 47/47 pass. `tsc --noEmit` clean.

### 8.6 Final closure (venue e2e and fresh live parity)
- **Venue, end-to-end on baseline 0075c2b:** tests/auditVenueReplay.test.ts now has two cases, Base AEON and Ethereum AEON (same contract, other chain). Both FAIL on the baseline with `actual ['Bitget'], expected []`. Both PASS on HEAD.
- **Still NOT RUNNABLE on baseline:** the verified-mapping positive case and the pure `resolveBitgetListing` unit cases. The baseline has no mapping concept, so there is no baseline result to compare. The positive case stays a unit-level control on HEAD only.
- **Fresh live runs with parity (current checker):** run_1797712578873_d12044 (56 universe) 56/56; run_1797712583585_87fb24 (19 universe) 19/19; run_1797712587380_72f882 (19 universe) 19/19. Zero violations of price ceiling, DISQUALIFIED composite, or Bitget claims in all three. Volatility is verified for 4/56 in the first run and 0/19 in the others. Unverified sigma prints UNVERIFIED with no "(est)" marker.
- **Not recoverable:** the earlier 55/56 run's text was not saved, so the claim that it was a checker false positive is not re-inspected. Runs made before the parity check existed have no parity result.
