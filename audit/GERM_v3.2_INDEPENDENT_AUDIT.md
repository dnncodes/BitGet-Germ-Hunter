# GERM v3.2 — Independent Technical Audit (Phase 1)

**Scope of this document:** the "audit before modifying" phase of the GERM v3.2 specification.
**No product code was changed.** Every number below was reproduced by running the real modules
(`audit/reproduce_findings.ts`) or by reading the cited line. Where something could not be
reproduced, it is marked UNVERIFIED.

**Repository state audited:** branch `claude/germ-v3-technical-audit-a8koso` at `f74bd67`
(merge of PR #1 `v0/audit-hardening`). ~46.5k lines TypeScript/TSX.

---

## 0. Executive summary

GERM is not yet an early-discovery engine in the sense the specification describes. The
codebase is a crypto-only, DEX-token "sniper" with a sub-$1 price gate, an ARRS score whose
inputs are partly **fabricated defaults**, a trading terminal that places live Bitget orders,
and an equities radar driven by **hardcoded** institutional-sentiment numbers.

The three most important findings:

1. **The primary selection gate filters on unit price.** A token priced at $1.05 is disqualified
   while an identical token at $0.90 qualifies. This is exactly the "low unit price ≠ value"
   error the specification forbids (F-03).
2. **The ARRS score silently invents inputs.** When whale flow, narrative, or unlock data are
   absent, the code substitutes +$280k smart-money inflow, narrative = 85, unlock = 3.5%, and
   the score rises by 36 points relative to honest inputs (F-01). The explainability modal
   hardcodes +$380k whale flow for every token.
3. **Several UI claims are not backed by code.** "Live smart money calls from 6 Telegram Alpha
   channels" has no ingestion code behind it; the Telegram feed file is dead code. The equities
   "institutional sentiment" scores are literal constants (84–98) in `goldenAssets.ts`.

What works: TypeScript type-checks cleanly (`tsc --noEmit`, exit 0). All 28 existing tests pass
(`tsx --test tests/*.ts`). The hard gates for honeypot, tax, and CEX/DEX divergence are real and
tested. The LLM narrative path has a validator that strips unsupported claims and falls back to a
deterministic baseline. The token-unlock module returns an honest `UNAVAILABLE` state instead of
mock data.

---

## 1. Verification performed

| Check | Command | Result |
|---|---|---|
| Dependency install | `npm install --ignore-scripts` (no `package-lock.json`; repo ships `bun.lock`) | OK, 500 packages |
| Type-check | `npx tsc --noEmit` | **exit 0, 0 errors** |
| Existing test suite | `npx tsx --test tests/*.ts` | **28 / 28 pass**, 0 fail |
| Reproduction harness | `npx tsx audit/reproduce_findings.ts` | Output in §4; reproduces every numeric claim |

**Test coverage gap (MEDIUM).** The 28 tests import `quantEngine`, `groundedNarrative`,
`scanTypes`, `bitgetSigner`, `securityGatewayService`, `firestoreRiskStore`, `goPlusService`,
and `csvSanitizer`. **None import `src/types/schemas.ts` (`computeQuantMetrics`) or
`src/scoring/arrs.ts`.** The ARRS formula that drives the card badges has zero tests. No
backtest, no server-route tests, no WebSocket tests, no Bitget ticker tests.

**What could not be verified (no network access to providers):** the sandbox allowlist does not
include `api.bitget.com`, `api.dexscreener.com`, `finnhub.io`, `api.gopluslabs.io`,
`api.coingecko.com`, or Firebase. Every live-provider behaviour (response shapes, rate limits,
freshness, whether an endpoint path exists) is therefore **UNVERIFIED** in this audit. Where
internal code gives evidence, it is cited.

---

## 2. Implementation inventory

Classifications: VERIFIED · PARTIALLY VERIFIED · UNVERIFIED · DEFECTIVE · SIMULATED · STATIC · MISSING

| # | Feature / module | Class | Evidence |
|---|---|---|---|
| 1 | Type-check & build pipeline | VERIFIED | `tsc` exit 0 |
| 2 | Existing unit tests (quant engine, narrative validator, GoPlus, Firestore risk store, CSV sanitizer, signer) | VERIFIED | 28/28 pass |
| 3 | Hard gate: honeypot, tax ≤ 5%, CEX/DEX divergence ≤ 5% | PARTIALLY VERIFIED | `quantEngine.ts:563+`; tested for gates; live feed UNVERIFIED |
| 4 | Hard gate: sub-$1.00 **unit-price ceiling** | DEFECTIVE | `quantEngine.ts:584`, `scanTypes.ts:79`; see C-1 |
| 5 | Golden quant score (liquidity 25%, accumulation 30%, valuation 20%, compression 25%) | PARTIALLY VERIFIED | `quantEngine.ts:918-1020` (`evaluateAndScoreUniverse`); formula reproduced, no backtest; see §3 |
| 6 | Qualitative score (`qualScore`) | DEFECTIVE | Baseline `42 + 6·fields + 8·candles + 10·catalyst − 8·flags − 15·risk`; zero verified fields still qualifies (F-04) |
| 7 | Composite = 0.75·quant + 0.25·qual | PARTIALLY VERIFIED | `groundedNarrative.ts:571`; weights untested; no calibration |
| 8 | ARRS in `types/schemas.ts` (`computeQuantMetrics`) | DEFECTIVE | Silent defaults (F-01); two ARRS implementations disagree (F-02) |
| 9 | ARRS in `scoring/arrs.ts` (`computeARRS`) | DEFECTIVE (latent) | Expects smnf as −100..100; a USD caller saturates it (F-02b → 97 vs 89). **No production call site**: `GoldenGermCard.tsx:18` imports it but never calls it |
| 10 | ARRS explainability modal | SIMULATED | `ArrsExplainabilityModal.tsx:40-42` hardcodes whale flow $380,000 and volume = 4.2 × liquidity; the modal's displayed ARRS and breakdown are built on these |
| 11 | Card "ARRS" badge & score | DEFECTIVE (mislabelled) | Score is `snapshotAdapter.ts:144` = `compositeScore` (quant 75% + qual 25%). The tooltip at `GoldenGermCard.tsx:1198` describes a 30/25/25/20 smart-money formula that is **not** what produces the number |
| 12 | Static Golden Germ DB (`data/goldenGerms.ts`) | STATIC / DEAD CODE | Named VCs, "$3.48M net inflow on Nansen"; imported by nothing |
| 13 | Telegram Alpha feed (`data/telegramFeeds.ts`) | STATIC / DEAD CODE | Hardcoded posts; no Telegram ingestion code exists anywhere |
| 14 | "Live smart money calls from 6 Telegram Alpha channels" (UI text) | DEFECTIVE (false claim) | `ScanProgressNotification.tsx:58`; no ingestion |
| 15 | Equities radar — quotes | PARTIALLY VERIFIED | `/api/finnhub/equities`; labelled "Static Reference Mode" when unconfigured (`GoldenAssetsRadar.tsx:225`) |
| 16 | Equities radar — institutional sentiment & "STRONG_INFLOW" flows | SIMULATED | `goldenAssets.ts:89-90,171-172,…`: 9 literal scores 84–98; **not** labelled static |
| 17 | Token unlock data | VERIFIED (honest-unavailable path) | `data/tokenUnlocks.ts:110-125` returns `UNAVAILABLE` rather than mock data |
| 18 | Browser-side Bitget HMAC signing with `secretKey` | DEFECTIVE (security) | `bitgetSigner.ts:166` (direct `fetch` to `api.bitget.com`); see H-1 |
| 19 | Browser-side trailing-stop price feed | DEFECTIVE (likely) | `usePriceFeedWithTrailingStop.ts:33` path `/api/v2/market/ticker`; server uses `/api/v2/spot/market/tickers`; see H-6 |
| 20 | Server-side Bitget spot order placement | PARTIALLY VERIFIED | `server.ts:3000+`; authenticated, idempotent via Firestore claim, risk ceilings; live behaviour UNVERIFIED |
| 21 | Browser-side mutations | VERIFIED (blocked) | `bitgetSigner.ts:123-125` throws `LIVE_TRADING_DISABLED` for non-GET |
| 22 | Kill switch | PARTIALLY VERIFIED | `killSwitch.assertTradingAllowed()` guards signer; server path not traced end-to-end |
| 23 | LLM narrative with claim stripping | PARTIALLY VERIFIED | `groundedNarrative.ts:437-557`; strips unsupported claims; numeric-hallucination coverage not tested |
| 24 | Fee model | DEFECTIVE (simplified) | `SmartProfitTracker.tsx:74`: flat 0.1% fee; break-even `entry·(1+2f)` ignores spread, slippage, minimums |
| 25 | $100 beginner mode | MISSING | No code path for budget, minimum order, fractional shares, or fee-adjusted sizing |
| 26 | Backtesting / walk-forward / survivorship control | MISSING | `grep backtest` → 0 hits |
| 27 | WebSocket / real-time streams / sequence-gap detection | MISSING | `grep WebSocket` → 0 hits; REST polling only |
| 28 | Data freshness state machine (LIVE/DELAYED/STALE/CACHED/STATIC/UNAVAILABLE) | MISSING (partial) | Only `FRESH`/`STALE` (expiry) and a binary connection badge (`BitgetConnectionStatusIndicator.tsx:92`) |
| 29 | Institutional/insider/13F/Form-4 ingestion | MISSING | No SEC EDGAR code; sentiment is hardcoded (row 16) |
| 30 | Catalyst monitor | MISSING | Catalysts are text fields; no ingestion; falls back to "UNVERIFIED" |
| 31 | Firestore security rules | PARTIALLY VERIFIED | Rules reviewed; not executed (no Firebase emulator in sandbox) |
| 32 | Admin authorisation | DEFECTIVE (hardcoded identity) | Two personal admin addresses hardcoded in 5 files (M-1) |
| 33 | Route authentication | PARTIALLY VERIFIED | Trading & account routes authenticated; several cost-bearing and state-changing routes are not (H-2) |
| 34 | Multi-stock discovery across sectors | MISSING | Equity path is a fixed 9-ticker list |
| 35 | Early-stage classification taxonomy (8 classes) | MISSING | Statuses are `QUALIFIED/WATCH/CONFLICTED/DISQUALIFIED` |

---

## 3. Report A — Independent technical audit: ranked defects

### CRITICAL

**C-1 · Unit-price ceiling is the primary selection gate.**
`quantEngine.ts:584-587` disqualifies any candidate with `priceUsd > maxPriceUsd` (default $1.00,
`scanTypes.ts:79`). The UI brands this as "Sub-$1 Asymmetric Sniper" (`App.tsx:536`).
*Reproduction (F-03):* identical fundamentals → `$0.90 QUALIFIED`, `$1.05 DISQUALIFIED`,
`$5.00 DISQUALIFIED`. Price has no relationship to valuation without supply: the gate selects for
nominal price, which the specification explicitly forbids (§2, rules 12 and 20.12).
*Failure scenario:* a $0.50 token with 500× the float of a $1.20 token with superior liquidity and
tokenomics is preferred. *Fix:* remove as a hard gate; use FDV/market-cap, float and liquidity, with
price shown only as a unit-cost fact for beginner affordability.

**C-2 · ARRS silently fabricates its inputs.**
`types/schemas.ts:316-322`: `safeNumber(undefined, fallback)` substitutes
`whaleNetFlow=+280,000`, `narrative=85`, `unlockPct=3.5`, `top10=24.5`, `liquidity=750k`,
`marketCap=15M`, `volume=4×liquidity`, `fdv=1.5×marketCap`.
*Reproduction (F-01):* the same token scores **87 with omitted inputs and 51 with honest inputs**
(whale = −1, narrative = 0). `smnfPassed` becomes `true` purely from the default.
The spec forbids fabricating whale flow, adoption, and unlock data (§9, §20.4).

The modal makes it worse: `ArrsExplainabilityModal.tsx:40-42` hardcodes
`volume24hUsd = liquidity × 4.2` and `whaleNetFlow24hUsd = 380_000` for **every** token, then
displays "Net Flow: +$380,000 (24h)" as if measured (SIMULATED, presented as live).

*Scope correction:* the card's headline score is **not** produced by this ARRS code. It is the
snapshot `compositeScore` (`snapshotAdapter.ts:144`). The fabricated inputs therefore affect the
explainability modal's ARRS and breakdown, not the card score. The card's tooltip is the separate
problem (H-4).

**C-3 · Card scores fall back to invented numbers.** Missing audit scores are replaced with
display constants: `GoldenGermCard.tsx:391` (`?? 92`), `ArrsExplainabilityModal.tsx:33`
(`|| 92`), `AutoPositionSizer.tsx:87,269` (`?? 80`, `?? 85`), `AsymmetricTrendChartD3.tsx:129`
(`|| 88`). A token with no score shows a plausible strong score. *Fix:* render `N/A` and a missing-data
flag; never coerce to a number.

### HIGH

**H-1 · Bitget API secret is held and used in the browser.**
`bitgetSigner.ts:166` builds `https://api.bitget.com${path}` and signs with `creds.secretKey` in the
page. `usePriceFeedWithTrailingStop.ts:33` calls it, and that hook is mounted by
`TrailingStopMonitor` inside `BitgetAutomationTerminal.tsx:783`. The onboarding modals collect the
secret and passphrase directly (`OnboardingWizard.tsx:139`, `BitgetApiKeyModal.tsx:616`).
The header comment in `bitgetSigner.ts` says "Zero-Persistence In-Memory Handling", and the
specification says "API keys stored exclusively in secure server-side secrets… No exposed provider
credentials in frontend bundles." Browser mutations are blocked (`bitgetSigner.ts:123-125`), which
limits the damage to **key exposure to any XSS in the page** rather than order placement.
Two code paths also contradict each other: `bitgetService.ts:786` tells the user credentials "are
sent to the app server", while the signer posts directly to Bitget. *Fix:* move all signed GETs
server-side; the browser should hold only a short-lived session token.

**H-2 · Cost-bearing and state-changing routes are unauthenticated.** No auth call was found in
these handlers (`server.ts`):
- `POST /api/scans/run` (line 4235) — triggers a live scan (rate-limited to 12/min per IP, but any
  caller can use it, and it spends upstream quota).
- `POST /api/scan-ai` (1364) and `POST /api/analyze-custom-token` (1493) — invoke paid Gemini calls.
- `POST /api/security/commit-parameters` (1007) — a state-changing POST; handler not fully reviewed
  (**UNVERIFIED** what it persists).
- `POST /api/telegram-webhook-ping` (3348) — sends outbound Telegram traffic.
- `GET /api/review-queue` (4082) — returns the discrepancy queue to unauthenticated callers, although
  `firestore.rules` restricts reads to authenticated users.
*Fix:* `authenticateExpressRequest` on every POST and on the queue; rate-limit by user, not only IP.

**H-3 · Static data is presented as live.** (a) Telegram "live smart money calls from 6 Telegram Alpha
channels" (`ScanProgressNotification.tsx:58`) — there is **no Telegram ingestion code**; the feed in
`telegramFeeds.ts` is an unimported hardcoded array. (b) Equities "institutional sentiment" (84–98)
and "STRONG_INFLOW" flow labels (`goldenAssets.ts`) are constants with no date, source, or
retrieval time; the radar discloses "Static Reference Mode" only for **quotes**, not for these
fields (`GoldenAssetsRadar.tsx:99,225`). *Fix:* delete the false claim; label every static field
`STATIC · as of <date>`.

**H-4 · Three different ARRS formulas are in circulation.**
| Source | Weights (liquidity / narrative / whale / unlock) |
|---|---|
| `scoring/arrs.ts`, `types/schemas.ts`, `GoldenGermCard` tooltip | 30 / 25 / 25 / 20 (tooltip describes this; the displayed card score is actually `compositeScore` = 75% quant + 25% qual) |
| `ArchitectureBlueprint.tsx:224` (in-app doc) | Narrative 20 + Catalyst 25 + Smart Money 25 + Tokenomics 20 + TA 10 |
| `quantEngine.ts` golden quant score | liquidity 25 / accumulation 30 / valuation 20 / compression 25, then 0.75·quant + 0.25·qual |

The user-facing documentation describes a formula the code does not compute. Two ARRS
implementations give different results for identical economics (F-02: 89 vs 97 vs 91).

**H-5 · No validation of any weight or threshold.** The specification requires backtesting and
out-of-sample calibration (§5, §13). None exists (MISSING, row 26). Every threshold (VLV 3–12,
liquidity $250k/$1M, unlock 10%, HDI 40%, FDV/MCap 3.0 vs 4.5) is a hand-chosen constant. Therefore
no "Golden Germ" claim of predictive value is **verified**.

**H-6 · Trailing-stop price feed probably never returns a price (UNVERIFIED live).**
`usePriceFeedWithTrailingStop.ts:33` requests `/api/v2/market/ticker`, and the hook's own comment says
"adjust path as needed." The server uses `/api/v2/spot/market/tickers` (`liveScanWorker.ts:292`).
If the path is wrong, the error is swallowed (`console.error`), `currentPrice` stays `null`, the stop
falls back to `entryPrice`, and **the trailing stop never fires**. Because a live Bitget request
could not be made from this sandbox, this stays UNVERIFIED; the internal inconsistency is the evidence.

**H-7 · Candidates qualify with zero verified provenance.** Reproduced (F-04): a candidate with no
verified provenance fields and no candle data is `QUALIFIED` with composite 68. The specification says
incomplete data must never receive a high score and that critical gates must not be bypassed by
missing inputs. Qualification is not conditioned on provenance. *Fix:* add a `DATA_INCOMPLETE` status
that cannot be `QUALIFIED`.

### MEDIUM

**M-1 · Two personal admin addresses hardcoded in five files** (`firebaseAuthGuard.ts:13`, `firebase.ts:38-39`,
`firestore.rules:30`, `api/bitget/proxy.ts:190`, `functions/src/index.ts:13`) and in `security_spec.md:20`.
Admin identity should come from configuration, not source.

**M-2 · Dead code that looks like live data.** `data/goldenGerms.ts` and `data/telegramFeeds.ts` are
never imported. They contain specific, unverifiable claims ("Backed by Delphi Digital, Pantera…",
"$40M committed TVL") that would be dangerous if reconnected. Delete or quarantine.

**M-3 · Fee model is a flat constant.** `SmartProfitTracker.tsx:74` hardcodes 0.1%. Break-even
`entry·(1+2f)` ignores spread, slippage, exchange minimum order, and withdrawal fees.

**M-4 · Default risk ceiling is large for a beginner.** `server.ts:1627` defaults
`BITGET_MAX_SINGLE_ORDER_USD` to 1000. For a $100 account this permits an order ten times the account.

**M-5 · No freshness model for real-time claims.** Only expiry-based `FRESH/STALE` exists. The
Bitget connection badge shows `LIVE` / `LIVE ACTIVE` whenever its status is `connected`
(`BitgetConnectionStatusIndicator.tsx:92`), with no check of the age of the last successful data.

**M-6 · Test coverage gap** (see §1): the two ARRS implementations and `computeQuantMetrics` have no tests.

**M-7 · Unauthenticated review-queue read** (see H-2) exposes internal telemetry.

**M-8 · Percentile normalisation depends on the peer set.** `normalizeInUniverse(raw, distribution, …)`
scores each token relative to the other candidates in the same run. Scores are therefore not comparable
across runs or universes. The function body was not fully audited — **UNVERIFIED** whether it degenerates
for universes of size 2–3.

### LOW / INFORMATIONAL

- **L-1** Model identifiers in code and UI (`gemini-4-hydrogen` default at `groundedNarrative.ts:440`;
  "Gemini 3.8 Flash" in `ScanProgressNotification.tsx:55`) are not verifiable from this repository.
- **L-2** `.env.example` lists Finnhub as "candle enrichment", but candle data is fetched from Bitget and
  GeckoTerminal (`finnhubService.ts:427,468`). Finnhub is used for quotes and macro only.
- **L-3** `security_spec.md` is a Firestore spec; it is not a product security review and makes claims
  (e.g., "Dirty Dozen covered") that were not executed against an emulator.

---

## 4. Reproduction output (`audit/reproduce_findings.ts`, run on this branch)

```
F-01a omitted whale/narrative inputs -> smnf24hUsd             280000
F-01a omitted whale/narrative inputs -> smnfPassed             true
F-01a omitted whale/narrative inputs -> narrative score        85
F-01a omitted whale/narrative inputs -> ARRS                   87
F-01b explicit whale=-1, narrative=0 -> ARRS                   51
F-02a schemas.ts computeQuantMetrics ARRS                      89
F-02b scoring/arrs.ts fed USD 380,000 as smnf                  97
F-02c scoring/arrs.ts with smnf=+50 (documented unit)          {"score":91,"rating":"high"}
F-03 identical fundamentals @ $0.9 -> status                   "QUALIFIED"
F-03 identical fundamentals @ $1.05 -> status                  "DISQUALIFIED"
F-03 identical fundamentals @ $5 -> status                     "DISQUALIFIED"
F-04 single candidate -> status                                "QUALIFIED"
F-04 single candidate -> quant / qual / composite              [76,42,68]
F-04 single candidate -> verified provenance fields            0
```

Note on F-03/F-04 fixtures: the candidate has no candle history and no provenance, so it is a
deliberately incomplete input. The point is that the gate does not refuse it.

---

## 5. Report B — Formula and quantitative audit

| Formula | Expression (as implemented) | Inputs & source | Units / range | Tested? | Status |
|---|---|---|---|---|---|
| VLV | `vol24h / liquidity` | DexScreener (UNVERIFIED live) | ratio; 3–12 "healthy" | Partly (quant engine) | PARTIALLY VERIFIED |
| Dilution index | `FDV / MCap` | CoinGecko/DexScreener | ratio; flag > 3.0 (schemas) / 4.5 (config) | No | DEFECTIVE — two thresholds for one concept |
| Market cap bounds | $2M–$200M (schemas) vs $2M–$150M (config) | — | — | No | DEFECTIVE — inconsistent |
| SMNF (smart-money net flow) | `whaleNetFlow24h` as USD | **No ingestion; default $280k or $380k** | USD | No | SIMULATED |
| HDI | `top10 ≤ 40%` | On-chain RPC / defaults 24.5% | % | No | UNVERIFIED (default fills gap) |
| Unlock pressure | `unlock% ≤ 10%`; score `100 − 5·u` | Token-unlock API (honest-unavailable path) | % | No | PARTIALLY VERIFIED |
| Liquidity score (schemas) | banded on VLV & liq | derived | 0–100 | No | DEFECTIVE — default-driven |
| ARRS (schemas) | 0.30·liq + 0.25·narr + 0.25·whale + 0.20·unlock | mixed | 0–100 | No | DEFECTIVE (C-2) |
| ARRS (`arrs.ts`) | whale = (smnf+100)/2 | caller passes USD | 0–100 | No | DEFECTIVE (F-02b) |
| Golden quant score | 0.25·liqDepth + 0.30·accum + 0.20·valAsym + 0.25·compression − overextension | candles, liquidity | 0–100 | Yes (partially) | PARTIALLY VERIFIED |
| Liquidity depth | 0.65·relRank + 0.35·log10 band | universe distribution | 0–100 | Partly | UNVERIFIED for small universes (M-8) |
| Quant→composite | 0.75·quant + 0.25·qual | config | 0–100 | Partly | PARTIALLY VERIFIED; weights uncalibrated (H-5) |
| Qualitative baseline | 42 + 6·fields + 8·candles + 10·catalyst − 8·flags − 15·risk, clamp [15,92] | provenance | 15–92 | No | DEFECTIVE — rewards field count, not evidence quality |
| Volatility | horizon-scaled log-return σ × fat-tail buffer 1.25 | 1h candles | % | Yes | VERIFIED (formula); live candles UNVERIFIED |
| OLS log-regression | slope over candles | candles | — | Yes | VERIFIED (formula) |
| Structural trade plan / Kelly sizing | stop = f(σ, 1.65), Kelly | candles | — | Yes | PARTIALLY VERIFIED; no real-fill slippage |
| Fee break-even | `entry·(1+2·0.1%)` | constant | — | No | DEFECTIVE (M-3) |
| Equity valuation (P/S, P/E, EV/Rev, DCF, FCF yield, ROIC) | — | — | — | — | MISSING |
| TVL, protocol revenue, RSI/MACD/EMA/ATR, drawdown | — | — | — | — | MISSING (no indicator library in the discovery path) |

**Reproducibility:** the quant engine is deterministic for fixed inputs and `nowMs` (verified by the
reproduction run). The ARRS paths are deterministic but reproduce **defaults**, not measurements.

---

## 6. Report C — Data integrity and synchronisation

| Provider | Used for | Access in code | Freshness handling | Status |
|---|---|---|---|---|
| DexScreener | token pairs, price, liquidity, volume | `liveScanWorker.ts:200-306` | TTL 15 min; `fetchedAt`, `expiresAt` | UNVERIFIED live |
| Bitget public market | CEX reference price, candles, tickers | `liveScanWorker.ts:292`, `finnhubService.ts:427` | none beyond TTL | UNVERIFIED live |
| GeckoTerminal | trending pools, OHLCV | `liveScanWorker.ts:204`, `finnhubService.ts:468` | none | UNVERIFIED live |
| GoPlus | honeypot, tax, owner privileges | `goPlusService.ts` (fail-closed) | — | VERIFIED (tested logic); live UNVERIFIED |
| CoinGecko | market cap, FDV cross-check | `data/coingecko.ts` | 60 s cache (per `.env.example`) | UNVERIFIED live |
| DefiLlama | TVL | `data/defillama.ts` | — | UNVERIFIED live |
| Token unlocks | vesting | `data/tokenUnlocks.ts` | returns `UNAVAILABLE` honestly | VERIFIED (honest path) |
| On-chain RPC | holder dispersion | `data/onChainRpc.ts` | — | UNVERIFIED live |
| Finnhub | equity quotes, macro | `finnhubService.ts` | "Static Reference Mode" fallback | PARTIALLY VERIFIED |
| Telegram | "alpha" posts | **none** | — | MISSING (claim is false, H-3) |
| SEC EDGAR / 13F / Form 4 | institutional & insider | **none** | — | MISSING |
| Gemini | narrative synthesis | `liveScanWorker.ts:656+` | validator strips claims | PARTIALLY VERIFIED |

**Synchronisation gaps against spec §8:**
- No WebSocket streams, no heartbeat, no sequence-gap detection, no duplicate-event detection
  (no streaming at all) — MISSING.
- REST polling with a single 15-minute TTL; no per-provider or per-session freshness thresholds.
- No `event_ts / provider_ts / received_ts` triple on records; only `fetchedAt`.
- No candle-level deduplication test; no missing-interval detection.
- Provider health is not monitored; failures are logged, not surfaced as an `UNAVAILABLE` state.

---

## 7. Report D — Asset discovery performance

**Question:** does the discovery logic find promising early-stage assets, or rank popular ones?

**Answer (evidence-limited): it ranks liquid, recently active DEX pairs under a $1 price cap.**

- Inputs that are measured (when providers respond): volume, liquidity, price changes, FDV/MCap.
- Inputs that are defaulted or static: whale flow (SMNF), narrative, unlock (where unavailable), some
  holder data, equity sentiment.
- The price cap (C-1) and the volume/liquidity bands select for **tradeable, already-active** pairs.
  Volume-to-liquidity velocity of 3–12 is a momentum/activity measure, not an adoption measure.
- **No backtest exists**, so no discovery precision, false-positive rate, or recall can be stated.
  The claim "identifies promising assets before they become popular" is **UNVERIFIED** and the
  codebase gives no way to test it (MISSING, §13).
- The equities side does not discover anything: it displays a fixed nine-ticker list.

**Conclusion:** currently closer to a momentum-and-liquidity screener with a price filter than to an
early-discovery engine. The "early" label is not supported by any timing measurement (no first-detection
timestamps, no score history, no discovery timeline — spec §6 is MISSING).

---

## 8. Report E — AI hallucination audit

| Test | Result |
|---|---|
| LLM output with an unsupported catalyst is stripped | Supported by `validateGroundedNarrative` (`groundedNarrative.ts:437-557`); tested in `tests/quantEngine.test.ts:437-439` (asserts ≥3 stripped claims for a hallucinated output) |
| LLM output with an invented numeric figure is stripped | **Not tested.** The validator checks claim lists; numeric-hallucination coverage is UNVERIFIED |
| Qualitative score derived from LLM text | Score is clamped to the deterministic fallback when claims are stripped (`groundedNarrative.ts:538`) — good |
| Telegram "smart money" statements in narrative | Telegram ingestion does not exist; any such text would be ungrounded (H-3) |
| Static fields shown as current research | **Yes** — equity sentiment and flows (H-3); modal whale flow $380k (C-2); Golden Germ DB claims (M-2, dead) |
| Institutional-interest claims | Equity sentiment is a constant; no 13F/Form 4 data (MISSING) |
| Model identity | Default model string `gemini-4-hydrogen` cannot be verified from the repo (L-1) |

**Conclusion:** the LLM path is the most carefully guarded part of the system, but the **surrounding UI
presents deterministic-looking and hardcoded values as research evidence.** The hallucination risk is
currently concentrated in those static and defaulted values, not in the model.

---

## 9. Report F — Beginner $100 affordability

| Requirement (§11) | Status |
|---|---|
| Budget input | MISSING |
| Available capital, min purchase, tradable quantity | MISSING |
| Fee estimate (broker/exchange, spread, withdrawal) | DEFECTIVE — flat 0.1% constant (M-3) |
| Fractional-share and geo-restriction awareness | MISSING |
| Downside scenarios in dollars (−5/−10/−20/−30/−50%) | MISSING (percent-only risk tiles exist in `RiskManagementDashboard`; not dollar-based — **UNVERIFIED** by reading only) |
| Discoverable vs purchasable distinction | MISSING |
| Order ceiling appropriate for a $100 account | DEFECTIVE — default $1000 (M-4) |
| Warning against leverage / over-diversification for beginners | MISSING |

**Conclusion:** the platform cannot currently help a $100 user. Its only affordability signal is the
unit-price ceiling (C-1), which is the wrong signal.

---

## 10. Report G — Prioritised improvement roadmap

**Immediate critical fixes** (no new features; small, testable diffs)
1. Remove the unit-price hard gate; keep price only as a beginner cost fact (C-1).
2. Make `computeQuantMetrics` and `computeARRS` refuse to default economic inputs: return `null` and
   status `DATA_INCOMPLETE`; add tests for each fallback (C-2, F-01).
3. Delete the hardcoded $380k flow and `volume = 4.2×liquidity` in the modal; compute from the snapshot (C-2).
4. Replace every `?? 92`-style score fallback with `N/A` (C-3).
5. Authenticate `/api/scans/run`, `/api/scan-ai`, `/api/analyze-custom-token`, `/api/telegram-webhook-ping`,
   `/api/security/commit-parameters`, and `/api/review-queue` (H-2).
6. Remove the false Telegram "live calls" claim (H-3).
7. Move signed Bitget GETs server-side; stop holding `secretKey` in the browser (H-1).
8. Add `DATA_INCOMPLETE` so no candidate without verified provenance can be `QUALIFIED` (H-7).

**High-priority upgrades**
9. Single ARRS definition with one source of truth; correct the in-app formula text (H-4).
10. Confirm the trailing-stop endpoint against Bitget docs and add a test that a null price is surfaced,
    not hidden (H-6).
11. Freshness state machine (LIVE/DELAYED/STALE/CACHED/STATIC/UNAVAILABLE) with per-provider thresholds (M-5, §8).
12. Golden-set unit tests for every formula in Report B, including `schemas.ts` and `arrs.ts`.

**Medium-priority enhancements**
13. Backtest harness: point-in-time universe, delisted tokens, fees, slippage, walk-forward (§13). Required
    before any weight is called "validated".
14. Separate equity discovery pipeline with the §5 equity weights, sourced from filings (§10).
15. Beginner $100 mode with budget, fees, minimums, and dollar scenarios (§11, Report F).
16. Admin identity from configuration; remove hardcoded addresses (M-1).
17. Delete dead data modules (M-2).

**Long-term advanced capabilities**
18. WebSocket ingestion with heartbeat, backoff, sequence-gap detection, and REST reconciliation (§8).
19. Catalyst monitor with verification status and "already priced in" assessment (§12).
20. Score history and discovery timeline with first-detection timestamps (§6).
21. Wallet attribution and whale-flow ingestion with explicit "unattributed" labelling (§10).

---

## 11. Report H — Implementation report

**No product code was changed in this phase.** The only additions are:

| File | Change | Why | Tests | Result |
|---|---|---|---|---|
| `audit/GERM_v3.2_INDEPENDENT_AUDIT.md` | new | Phase 1 deliverable | — | — |
| `audit/reproduce_findings.ts` | new | Makes every audit number re-runnable | Run via `npx tsx audit/reproduce_findings.ts` | Output in §4 |

Installed dependencies (`node_modules/`) are gitignored. No lockfile was generated.

---

## 12. Report I — Acceptance status against the specification

| Spec section | Requirement | Status | Note |
|---|---|---|---|
| §3 | Existing-project audit with A–J per feature | PARTIALLY PASSED | Inventory §2 covers the major modules; not every file |
| §4A | Equity discovery across sectors | FAILED | Fixed 9-ticker list |
| §4B | Crypto discovery across ecosystem categories | PARTIALLY PASSED | DEX-pair momentum only; no category taxonomy |
| §5 | Separate stock and crypto scoring | FAILED | Crypto only |
| §5 | Weights calibrated and out-of-sample tested | FAILED | No backtest |
| §6 | 8-class classification & discovery timeline | FAILED | Not implemented |
| §7 | Formula audit with tests | PARTIALLY PASSED | Audited; several formulas untested |
| §8 | Real-time / WebSocket / freshness states | FAILED | REST only |
| §9 | Source attribution & FACT/CALC/ESTIMATE labels | PARTIALLY PASSED | Provenance fields exist; labelling absent in UI |
| §9 | AI never invents figures | PARTIALLY PASSED | Narrative validator; numeric coverage untested; static UI values violate it |
| §10 | Institutional analytics, separate confidence | FAILED | Hardcoded |
| §11 | $100 beginner mode | FAILED | Missing |
| §12 | Catalyst engine | FAILED | Missing |
| §13 | Backtesting | FAILED | Missing |
| §14 | Risk / fraud filters incl. critical override | PARTIALLY PASSED | Honeypot/tax/GoPlus gates; no override for unverified provenance (H-7) |
| §15 | UI navigation (16 sections) | FAILED | Different navigation |
| §16 | Structured AI research report | PARTIALLY PASSED | Narrative exists; not the 15-part template |
| §17 | Security: server-only keys | FAILED | H-1 |
| §17 | Route authorisation | FAILED | H-2 |
| §18 | Automated QA | PARTIALLY PASSED | 28 tests pass; gaps listed in §1 |
| §19 | Deliverables A–I | PARTIALLY PASSED | This document (A, B, C-partial, D, E, F, G, I); H is no-change |

**Not tested:** live provider behaviour, Firestore rules execution (no emulator), trading against a real
or demo Bitget account, and the Python bot code generated in `BitgetAutomationTerminal.tsx`.

---

## 13. What was not done, and why

This turn completed **the audit phase only**, as the specification's first instruction and the user's
request to "begin with the independent audit" require. The implementation phases (§10 roadmap) were
**not started**: several fixes change user-visible scoring and would need the user's approval for the
direction they take (for example, whether to keep a price-based screen as a beginner filter). I can start
with the "immediate critical fixes" in §10 on request.


---

## 14. Remediation log (implementation phase, this branch)

Verification at the end of this phase: `npx tsc --noEmit` exit 0; `npx tsx --test tests/*.ts` **89 pass, 0 fail**;
`npm run build` exit 0 (client and server bundles). Live provider behaviour is still **not verified**
(no network access to the providers from the sandbox).

### 14.1 Audit findings: status after remediation

| ID | Finding | Status | What changed |
|---|---|---|---|
| C-1 | Unit-price gate selects on price | FIXED (default); legacy opt-in kept | `enforceUnitPriceCeiling` (default `false`) gates `quantEngine`, the candidate prefilter in `liveScanWorker`, the narrative label, and the trade console. Invalid prices still block. Tests: `tests/quantEngine.test.ts`. |
| C-2 | ARRS fabricates missing inputs; modal hardcodes $380k and 4.2× volume | FIXED | Single strict implementation `src/scoring/quantMetrics.ts` returns `DATA_INCOMPLETE` with no score when any input is missing. Defaulting `computeQuantMetrics` deleted. Modal rewritten. Tests: `tests/quantMetrics.test.ts` (9 cases). |
| C-3 | Fallback scores shown as real (`?? 92`, `?? 85`, `|| 88`) | FIXED | Replaced with `N/A`. `AutoPositionSizer` now uses **0.5×** size when the score is missing. This is a policy choice; change it if you prefer another value. |
| H-1 | Browser holds and uses the Bitget secret | PARTIALLY FIXED | Trailing-stop price feed now calls the server's public ticker route; the hook no longer touches credentials. **Still open:** `bitgetSigner.ts` (client-side signing) and the onboarding and API-key modals still collect the secret in the browser. |
| H-2 | Unauthenticated routes | PARTIALLY FIXED | `/api/telegram-webhook-ping` and `/api/review-queue` now require a Firebase ID token; the diagnostic UI sends it. **Open (product decision):** `/api/scans/run`, `/api/scan-ai`, `/api/analyze-custom-token` are called anonymously by the public UI, so requiring sign-in would change access. |
| H-3 | Static data presented as live | PARTIALLY FIXED | False Telegram "live calls" text replaced. Dead modules `src/data/goldenGerms.ts` and `src/data/telegramFeeds.ts` deleted (recoverable from git). **Open:** static equity sentiment values in `goldenAssets.ts` still lack a per-field "STATIC" label. |
| H-4 | Three ARRS formulas in circulation | PARTIALLY FIXED | Single ARRS implementation. Card tooltip corrected to describe the composite. **Open:** `ArchitectureBlueprint.tsx` still shows the old text formula. |
| H-5 | No validation of weights | OPEN | Backtest harness added (`src/backtest/walkForward.ts`); no historical dataset, so **no weight is validated**. |
| H-6 | Trailing stop probably never receives a price | PARTIALLY FIXED | Now uses the server route. The server's REST path `/api/v2/spot/market/tickers` is still **unverified against Bitget's live API**. |
| H-7 | Candidates qualify without verified provenance | FIXED | Fewer than 3 verified provenance fields → `WATCH` with `DATA_INCOMPLETE`. Tests: `tests/phase1Regression.test.ts`. |
| M-1 | Hardcoded admin emails | OPEN | |
| M-2 | Dead data modules | FIXED | Deleted (git history retains them). |
| M-3 | Flat 0.1% fee constant | OPEN in UI; FIXED in new code | `src/beginner/budget.ts` refuses to evaluate without a verified fee. |
| M-4 | $1000 default order ceiling for a $100 account | OPEN | Configuration decision. |
| M-6 | Test gap for ARRS | FIXED | 9 ARRS tests plus the platform suite. |

### 14.2 Corrections to the original audit

- **`/api/security/commit-parameters` (finding H-2):** I described it as state-changing. It always returns
  HTTP 503 and writes nothing. It is a disabled stub, so no action was needed. The report's H-2 list is corrected here.
- **ARRS card score (finding C-2 scope):** the card's headline number is the snapshot `compositeScore`, not
  the ARRS formula. The fabricated inputs affected only the explainability modal. Section 3 has been
  annotated accordingly.
- **Narrative-stripping coverage:** the audit said it was "not tested"; `tests/quantEngine.test.ts:437-439`
  does assert at least three stripped claims. Numeric-hallucination coverage is still untested.

### 14.3 Phases 1–9: honest status

| Phase | Scope | Status |
|---|---|---|
| 1 | Critical fixes | **Mostly done.** Open items above are either product decisions or follow-ups. |
| 2 | Bitget market data | **Partial.** Instrument registry, candle normaliser, and gap detection are built and tested on synthetic fixtures. **Not built:** REST client, WebSocket streams, reconnection, reconciliation. Payload field names are unverified against live responses. |
| 3 | Bitget account and trading | **Not built.** Keys must stay server-side with encryption and read-only scope. Order execution needs the precheck list from the specification, idempotency, and fill reconciliation. None of this exists yet. |
| 4 | Wallet and multichain | **Registry only.** `src/wallet/capabilities.ts` defaults every capability to UNVERIFIED. The Bitget Wallet chain list conflicts across sources, so no chain is marked supported. No WalletConnect or injected-provider integration. |
| 5 | Discovery pipeline | **Partial.** Token identity (chain + contract), three-tier security verdicts with critical override, and the stage lifecycle are built and tested. **Not wired** into the live scanner. |
| 6 | Price action, volume profile, supply and liquidity | **Built and tested** as pure functions (`src/analytics/`). Hand-computed expectations. **Not yet** displayed in the UI or used by the scanner. |
| 7 | MCP and plugin governance | **Governance layer only** (`src/mcp/pluginRegistry.ts`): licence gating, consent, rate limits, untrusted-result wrapper. No MCP servers connected. |
| 8 | Quantitative research, beginner, portfolio | **Calculators built and tested**: `src/beginner/budget.ts` (requires verified fee and spread), `src/portfolio/pnl.ts` (average cost, transfer de-duplication). **Not built:** equity model, UI, alerts. |
| 9 | Backtest and acceptance | **Harness only**: walk-forward splits, costs, metrics, precision and recall. **No historical data, no backtest run, no evidence of an edge.** |

**Not done in this phase:** charting integration (Lightweight Charts is Apache-2.0; Advanced Charts requires a
licence), UI navigation restructure, live Bitget and provider testing, and wiring the new modules into the
product. The new modules are tested libraries, not product features yet.
