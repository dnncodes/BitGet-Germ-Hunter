# Golden Germ Hunter v3.2 — Institutional audit (run `run_1797712321318_e52026`)

Branch: `audit/p0-fixes`. Scope: code as it stands on the branch. Each finding cites `file:line` or is marked `UNVERIFIED / MISSING`.

**What this audit can and cannot prove.** Scan runs are held in memory (`runLiveScan`), so the run's own numbers (`0 Qualified · 56 Blocked`, `$18,818`, `5 Spot Assets`, the AEON 198.8% divergence) are **UNVERIFIED** from the repository. Findings below are about the code paths that produce those observations.

---

## 1. Executive readiness scorecard

Scores are the auditor's judgement from the evidence in §2, not a metric.

| Area | Score (0–100) | Basis |
|---|---|---|
| Quantitative rigor | 55 | Volatility and matching defects fixed on branch; Kelly formula correct (§3); no live out-of-sample proof. |
| Security & auth | 40 | Credentials live in plaintext server memory (`server.ts:1682`, `:2226`); live Google sign-in unverified. |
| Production reliability | 45 | Split-brain balance display and diagnostic retry storm fixed on branch, not deployed; live build still old. |
| Investor fundability | 25 | No verified live performance, no deployment proof, several items open. |

**Top P0 blocker:** the code fixes are on an unmerged branch and not deployed, and live Google sign-in on `dnn.solforbs.com` has not been verified. Among code defects, the most serious was sizing orders from an unverified volatility proxy (D2, fixed on branch).

---

## 2. Defect matrix

`Sev`: P0 = capital or trust risk; P1 = wrong display or reliability; P2 = hygiene.

| ID | Sev | Component | Exact evidence | Root cause | Exact fix / status |
|---|---|---|---|---|---|
| D1 | P0 | Auth + balance display | `BitgetSecurityBanner.tsx:117` (label from `isRealAccount` flag); `BitgetAutomationTerminal.tsx:374` (badge from the same flag); `bitgetService.ts:428` and `:458` return `getAvailableUsdt()` while suspended | Two sources of truth (a sticky module flag and the diagnostic). Cached balances are returned while the handshake is failing. | **Fixed on branch (P0-A):** `src/utils/authDisplayState.ts` `deriveAuthDisplayState`; banner and terminal labels and balance cells use it. Balance shows `—` unless the diagnostic is `Protected`. |
| D2 | P0 | Volatility → sizing | `quantEngine.ts:140-150` proxy fallback `max(…,6.0)×1.25` (= 7.5% floor) with `verified:false`; `BitgetQuantSniperConsole.tsx` displayed the number and sized from it | Unverified proxy used as a sigma and as an order-size input. | **Fixed on branch (P0-B):** `gateSizingOnVolatility` (`quantEngine.ts`) requires verified bars and N ≥ 12; console shows `UNVERIFIED` and zero size when blocked. |
| D3 | P1 | Diagnostic loop | `bitgetService.ts` `fetchBitgetBalance` re-ran `runDiagnostic` and logged `[DIAGNOSTIC SUSPENDED]` on every call; ping interval `bitgetService.ts:~113-117` fires every 15 s | No backoff on repeated failure. | **Fixed on branch (P0-C):** `src/utils/diagnosticBackoff.ts`, exponential from 10 s, capped at 5 min, reset on success. |
| D4 | P1 | Universe contamination | `EXCLUDED_ASSET_CONTRACTS` / `ASSET_CLASS_EXCLUDED` in `quantEngine.ts` (NVDAC, CIRBTC, USDG) | Excluded by contract address; prior audit. | Closed on `audit/p0-fixes` (earlier commits). **UNVERIFIED** for the run's other rows (`$LINK`, `$GMX`, `$MORPHO`, `$ANTC`, `$CASH`): the price ceiling `maxPriceUsd` is in `DEFAULT_SCAN_CONFIG` (`scanTypes.ts`), but this audit did not replay the run to confirm each row was rejected by it. |
| D5 | P1 | Cross-venue matching | `resolveBitgetListing` (`quantEngine.ts`) now requires `(chainId, contractAddress, decimals)` | Ticker-only matching. | Closed on `audit/p0-fixes` (commit `40151f9`). The positive path is tested only on HEAD; baseline `0075c2b` has no decimals concept. |
| D6 | P1 | Composite score | `compositeCap.ts`: `INCOMPLETE_COMPOSITE_CAP = 49` | Incomplete data scored like complete data. | Closed on branch (prior audit). |
| D7 | P2 | API key validator | `BitgetApiKeyModal.tsx`, `credentialNormalize.ts` | Hard-coded 34/64 gates; invisible characters counted. | Closed (commit `d735e2d`). |
| D8 | P0 | Credential storage | `server.ts:1682` (`serverSessionVault` is a plaintext `Map`), `:2226` (secret and passphrase stored as-is) | No encryption at rest in memory; 24 h TTL. | **Open.** Route requires sign-in (`server.ts:2200`). Encrypting with an in-process key gives little protection against a memory dump; needs a design decision. |
| D9 | P0 | Auth gate, live | Sign-in failure on `dnn.solforbs.com` (prior goal) | Firebase authorized domain not confirmed. | **Open, needs the user.** Code shows the error now; the live Firebase code is unknown. |
| D10 | P2 | Run data | Run `run_1797712321318_e52026` | In-memory only. | **UNVERIFIED / MISSING.** Provide the run JSON to audit its rows. |

---

## 3. Math and SSOT reconciliation

### 3.1 Kelly and risk-bounded sizing (recomputed by hand)

Inputs from the brief: $E = \$18{,}818$, $p = 0.48$, $b = 4.04$, $\kappa = 0.25$, risk $1.5\%$, $d_{\text{stop}} = 6.18\%$.

$$f^* = \frac{p\,b - (1-p)}{b} = \frac{0.48 \cdot 4.04 - 0.52}{4.04} = \frac{1.4192}{4.04} = 0.35129 \;(35.13\%)$$

The brief states $35.14\%$; the difference is input rounding, not the formula.

$$\kappa f^* = 0.25 \cdot 0.35129 = 0.08782 \;(8.78\%) \;\Rightarrow\; 18818 \cdot 0.08782 = \$1{,}652.6$$

The brief states $\$1{,}653.08$. The difference of about $0.5 comes from the unrounded $\kappa f^*$. Not material.

$$\text{risk} = 0.015 \cdot 18818 = \$282.27$$

$$\text{size}_{\text{risk}} = \frac{\text{risk}}{d_{\text{stop}}} = \frac{282.27}{0.0618} = \$4{,}567.5$$

The brief states $\$4{,}564.46$, which implies $d_{\text{stop}} = 6.1845\%$. The gap comes from the displayed rounded stop. Not material.

$$\text{final} = \min(\kappa f^* E,\; \text{size}_{\text{risk}},\; \text{MAX\_POSITION\_USD}) = \min(1652.6,\ 4567.5,\ 1000) = \$1{,}000.00$$

The cap is `MAX_POSITION_USD`, which matches the brief. **Fees, slippage and spread: UNVERIFIED.** I did not confirm that `computeTradePlan` or the sizing function subtracts them from the stop or target prices.

### 3.2 Volatility

Log returns $r_t = \ln(P_t / P_{t-1})$ and $s$ = sample standard deviation (`quantEngine.ts:79` onward). With fewer than 4 closes the function returns a proxy with `verified:false`. The gate (`gateSizingOnVolatility`) now requires `verified && N ≥ 12`. $N$ = sampleCount.

### 3.3 OLS

`computeOlsLogRegression` fits $\ln P$ on time. Slope $\beta$, $R^2$, $\sigma_e$ and $p$-value were **not** re-derived in this audit; the reported values are UNVERIFIED here.

### 3.4 SSOT thresholds

Single source of truth: `DEFAULT_SCAN_CONFIG` in `src/engine/scanTypes.ts` (`maxPriceUsd`, liquidity, market-cap band, VLV, FDV/MCap, security risk). Volatility gate: `MIN_VERIFIED_VOL_BARS = 12` in `quantEngine.ts`. Diagnostic backoff: `DIAGNOSTIC_BACKOFF_BASE_MS = 10_000`, `DIAGNOSTIC_BACKOFF_CAP_MS = 300_000` in `diagnosticBackoff.ts`.

---

## 4. Patches (branch, uncommitted at time of writing)

- **P0-A** `src/utils/authDisplayState.ts` (new): `deriveAuthDisplayState({ isRealAccount, diagnosticStatus })` returns `{ mode, showBalance, label }`. Wired into `BitgetSecurityBanner.tsx` (status label) and `BitgetAutomationTerminal.tsx` (badge, equity, available USDT).
- **P0-B** `src/engine/quantEngine.ts`: `gateSizingOnVolatility`, `MIN_VERIFIED_VOL_BARS`. Wired into `BitgetQuantSniperConsole.tsx` (sizing returns `finalPositionUsd: 0` when blocked; σ shows `UNVERIFIED`).
- **P0-C** `src/utils/diagnosticBackoff.ts` (new), used by `src/utils/bitgetService.ts` `fetchBitgetBalance`.

The `35 / 34` validator is already fixed on branch and was not re-patched.

---

## 5. Red-green verification

Test file: `tests/auditV32.test.ts` (11 tests).

| Patch | Red (before the module existed) | Green (after) |
|---|---|---|
| P0-A | `Cannot find module '…/authDisplayState'`, 0/1 loaded | 4/4 pass |
| P0-B | Same as above for `gateSizingOnVolatility` | 4/4 pass |
| P0-C | Same as above for `DiagnosticBackoff` | 3/3 pass |

**Limit of this red step.** The red state is "module not found", which is weaker than "old behaviour fails". The old behaviour was checked by reading the pre-patch lines (D1–D3 evidence above), not by a test against the old code path. A test that calls the old `fetchBitgetBalance` directly would need a network or diagnostic stub and was not written.

**Full suite:** `npx tsc --noEmit` clean; `node --import tsx --test tests/*.test.ts` **73/73 pass**.

---

## 6. Open items

1. D8: credential encryption at rest is a design decision for the user.
2. D9: confirm `dnn.solforbs.com` in Firebase Authorized domains; then test live sign-in.
3. D10: provide the run JSON to check the run's own rows.
4. Fees, slippage and spread in the trade plan (§3.1): UNVERIFIED.
5. OLS statistics (§3.3): UNVERIFIED.
6. Deploy: none of the branch fixes is live.
