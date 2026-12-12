import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildGoPlusTokenSign,
  getGoPlusCredentials,
  normalizeContractAddressForChain,
  parseGoPlusSecurityEntry,
} from '../src/server/goPlusService';
import {
  createDefaultRiskControlState,
  evaluateUserExecutionGate,
  sanitizeFirestoreDocId,
} from '../src/server/firestoreRiskStore';
import {
  buildSafeCsv,
  escapeCsvCell,
  sanitizeCsvFormulaValue,
} from '../src/utils/csvSanitizer';

test('getGoPlusCredentials resolves canonical GOPLUS_API_KEY and GOPLUS_SECRET_KEY env vars', () => {
  const prevKey = process.env.GOPLUS_API_KEY;
  const prevSecret = process.env.GOPLUS_SECRET_KEY;
  const prevLegacy = process.env.GOPLUS_APP_SECRET;
  try {
    process.env.GOPLUS_API_KEY = 'gp_live_key_123456';
    process.env.GOPLUS_SECRET_KEY = 'gp_live_secret_654321';
    delete process.env.GOPLUS_APP_SECRET;
    const creds = getGoPlusCredentials();
    assert.equal(creds.isConfigured, true);
    assert.equal(creds.appKey, 'gp_live_key_123456');
    assert.equal(creds.appSecret, 'gp_live_secret_654321');
  } finally {
    if (prevKey === undefined) delete process.env.GOPLUS_API_KEY;
    else process.env.GOPLUS_API_KEY = prevKey;
    if (prevSecret === undefined) delete process.env.GOPLUS_SECRET_KEY;
    else process.env.GOPLUS_SECRET_KEY = prevSecret;
    if (prevLegacy === undefined) delete process.env.GOPLUS_APP_SECRET;
    else process.env.GOPLUS_APP_SECRET = prevLegacy;
  }
});

test('buildGoPlusTokenSign computes exact SHA-1(app_key + time + app_secret)', () => {
  const appKey = 'gp_test_key_12345';
  const appSecret = 'gp_test_secret_67890';
  const unixTime = 1765480000;
  const expected = crypto
    .createHash('sha1')
    .update(`${appKey}${unixTime}${appSecret}`)
    .digest('hex');

  assert.equal(buildGoPlusTokenSign(appKey, appSecret, unixTime), expected);
  assert.equal(buildGoPlusTokenSign(appKey, appSecret, unixTime).length, 40);
});

test('normalizeContractAddressForChain lowercases EVM, preserves Base58 Solana case, and rejects traversal/invalid inputs', () => {
  // EVM checksummed address -> lowercased
  const evmChecksum = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';
  assert.equal(normalizeContractAddressForChain(evmChecksum, '8453'), evmChecksum.toLowerCase());

  // Solana Base58 mint -> exact case preserved
  const solMint = 'So11111111111111111111111111111111111111112';
  assert.equal(normalizeContractAddressForChain(solMint, 'solana'), solMint);
  const solMixed = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  assert.equal(normalizeContractAddressForChain(solMixed, 'solana'), solMixed);

  // Path traversal / malformed inputs rejected
  assert.equal(normalizeContractAddressForChain('../admin/secret', '8453'), null);
  assert.equal(normalizeContractAddressForChain('0x1234', '1'), null);
  assert.equal(normalizeContractAddressForChain('invalid!solana/path', 'solana'), null);
});

test('parseGoPlusSecurityEntry fails closed on empty/incomplete payloads and scales decimal taxes without 100x bugs', () => {
  // Empty payload -> fail-closed UNVERIFIED
  const emptyEvm = parseGoPlusSecurityEntry({}, '0x1111111111111111111111111111111111111111', '8453', 'BEARER_TOKEN');
  assert.equal(emptyEvm.auditStatus, 'UNVERIFIED');
  assert.equal(emptyEvm.passed, false);
  assert.equal(emptyEvm.securityRiskScore, 100);

  // Missing is_honeypot -> fail-closed UNVERIFIED
  const missingHp = parseGoPlusSecurityEntry(
    { buy_tax: '0.01', sell_tax: '0.01' },
    '0x1111111111111111111111111111111111111111',
    '8453',
    'BEARER_TOKEN'
  );
  assert.equal(missingHp.auditStatus, 'UNVERIFIED');
  assert.equal(missingHp.passed, false);

  // Clean EVM token with decimal taxes: '0.05' -> 5%, '0.005' -> 0.5%
  const cleanEvm = parseGoPlusSecurityEntry(
    {
      is_honeypot: '0',
      buy_tax: '0.05',
      sell_tax: '0.005',
      is_open_source: '1',
      is_mintable: '0',
      is_proxy: '0',
      cannot_sell_all: '0',
      owner_address: '0x0000000000000000000000000000000000000000',
    },
    '0x1111111111111111111111111111111111111111',
    '8453',
    'BEARER_TOKEN'
  );
  assert.equal(cleanEvm.auditStatus, 'VERIFIED');
  assert.equal(cleanEvm.passed, true);
  assert.equal(cleanEvm.buyTaxPct, 5);
  assert.equal(cleanEvm.sellTaxPct, 0.5);

  // 100% tax ('1') & honeypot ('1') strictly blocked
  const honeypotEvm = parseGoPlusSecurityEntry(
    {
      is_honeypot: '1',
      buy_tax: '0',
      sell_tax: '1',
      is_open_source: '0',
    },
    '0x2222222222222222222222222222222222222222',
    '1',
    'BEARER_TOKEN'
  );
  assert.equal(honeypotEvm.auditStatus, 'VERIFIED');
  assert.equal(honeypotEvm.isHoneypot, true);
  assert.equal(honeypotEvm.sellTaxPct, 100);
  assert.equal(honeypotEvm.passed, false);

  // Solana nested fields: closable.status = '1' -> blocked honeypot
  const riskySol = parseGoPlusSecurityEntry(
    {
      mintable: { status: '1' },
      closable: { status: '1' },
      freezable: { status: '0' },
      non_transferable: '0',
      transfer_fee: { current_fee_rate: '0.02' },
    },
    'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    'solana',
    'BEARER_TOKEN'
  );
  assert.equal(riskySol.auditStatus, 'VERIFIED');
  assert.equal(riskySol.isHoneypot, true);
  assert.equal(riskySol.isMintable, true);
  assert.equal(riskySol.buyTaxPct, 2);
  assert.equal(riskySol.passed, false);
});

test('evaluateUserExecutionGate enforces Kill Switch, combined realized+unrealized drawdown breaker, and clientOid idempotency', () => {
  const baseState = {
    ...createDefaultRiskControlState('uid_trader_1'),
    equityBaselineUsd: 10_000,
    maxDailyDrawdownPct: 5.0,
  };

  // 1. Clean execution passes
  const clean = evaluateUserExecutionGate(baseState, {
    clientOid: 'ggh_snipe_run1_tok1',
    existingClientOids: new Set(['ggh_snipe_other']),
  });
  assert.equal(clean.allowed, true);
  assert.equal(clean.code, 'OK');

  // 2. Kill Switch active blocks execution
  const killed = evaluateUserExecutionGate({
    ...baseState,
    killSwitchEngaged: true,
    killSwitchReason: 'Emergency volatility halt',
  });
  assert.equal(killed.allowed, false);
  assert.equal(killed.code, 'KILL_SWITCH_ACTIVE');

  // 3. Combined daily realized (-300) + unrealized (-250) = -550 (-5.5% >= 5.0%) trips breaker
  const ddBlocked = evaluateUserExecutionGate({
    ...baseState,
    dailyRealizedPnlUsd: -300,
    dailyUnrealizedPnlUsd: -250,
  });
  assert.equal(ddBlocked.allowed, false);
  assert.equal(ddBlocked.code, 'DAILY_DRAWDOWN_LOCKED');
  assert.equal(ddBlocked.dailyNetPnlUsd, -550);
  assert.equal(ddBlocked.dailyDrawdownPct, 5.5);

  // 4. Duplicate clientOid replay blocked
  const dupBlocked = evaluateUserExecutionGate(baseState, {
    clientOid: 'ggh_snipe_run1_tok1',
    existingClientOids: new Set(['ggh_snipe_run1_tok1']),
  });
  assert.equal(dupBlocked.allowed, false);
  assert.equal(dupBlocked.code, 'DUPLICATE_CLIENT_OID');
});

test('sanitizeFirestoreDocId and CSV formula neutralizer prevent path traversal and spreadsheet injection', () => {
  assert.equal(sanitizeFirestoreDocId('../users/victim/secrets'), '___users_victim_secrets');
  assert.ok(!sanitizeFirestoreDocId('a/b/c?x=1').includes('/'));

  assert.equal(sanitizeCsvFormulaValue('=CMD|\' /C calc\'!A0'), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeCsvFormulaValue('+2+3'), "'+2+3");
  assert.equal(sanitizeCsvFormulaValue('-1+1'), "'-1+1");
  assert.equal(sanitizeCsvFormulaValue('@SUM(A1:A5)'), "'@SUM(A1:A5)");
  assert.equal(sanitizeCsvFormulaValue('AERO'), 'AERO');

  const csv = buildSafeCsv(['Symbol', 'Note', 'Amount'], [
    ['=HYPERLINK("http://evil.example","Click")', 'Normal "quoted" text', 125.5],
  ]);
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil.example"",""Click"")"'));
  assert.ok(csv.includes('"Normal ""quoted"" text"'));
  assert.equal(escapeCsvCell(42.5), '42.5');
});
