// BTC Ledger bot v1 — "Sirius Ledger": EMA trend-follower with fee discipline and a drawdown guard.
//
// Strategy (see STRATEGY.md): per asset (ETH, SOL, RAY quoted in BTC) follow the EMA8/EMA32
// trend on log closes. Buy 30% of total holdings when the fast EMA sits clearly above the slow
// EMA and price is above the fast EMA; exit 100% on trend flip, a 3% stop below entry, or a
// 4% trailing stop from the peak since entry. An own-ledger simulation tracks BTC balance,
// positions and equity exactly the way the replay does (fills at the next candle's open, 0.3%
// fee); when equity falls 5% below its peak, all positions are closed and new buys pause for
// 24 steps. No randomness, no clock, no network: every decision is a pure function of the
// lines seen so far, so two runs agree line for line.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON object per line in, one decision per line out.
// Prices are decimal integer strings in pBTC; money math is BigInt, trend math is Number on
// log prices. Every line is answered, even one it cannot read (hold).

const STEP_MS = 15 * 60_000;
const HOLD = { action: 'hold' } as const;

// --- tunable parameters (fixed constants, not fitted per-window) ---
const EMA_FAST = 8; // spans ~2h
const EMA_SLOW = 32; // spans ~8h
const BUY_TREND = 0.004; // fast EMA must clear slow EMA by 0.4%
const BUY_PCT = 30; // % of total holdings per entry, one position per asset
const SELL_TREND = -0.001; // fast EMA 0.1% below slow EMA: trend flipped
const STOP_PCT = 0.03; // sell when close is 3% below entry close
const TRAIL_PCT = 0.04; // sell when close is 4% below the peak close since entry
const GUARD_DD = 0.05; // equity 5% below peak: close everything, pause buys
const GUARD_PAUSE_STEPS = 24; // 6h pause after a guard trip
const REBUY_COOLDOWN = 4; // steps after a sell before the same asset may be bought
const NO_BUY_AFTER_STEP = 280; // of 288: late buys fill then get force-sold, not worth it

interface AssetState {
  emaFast: number | null;
  emaSlow: number | null;
  lastClose: bigint | null;
  peakClose: bigint | null; // peak close since entry, while holding
  entryClose: bigint | null; // close at the line the buy was decided on
  pos: bigint; // quantity held, in 1e-12 units
  pending: { side: 'buy' | 'sell'; t: number; spend: bigint; pct: number } | null;
  cooldownUntilStep: number;
}

const assets = new Map<string, AssetState>();
function assetState(a: string): AssetState {
  let s = assets.get(a);
  if (s === undefined) {
    s = { emaFast: null, emaSlow: null, lastClose: null, peakClose: null, entryClose: null, pos: 0n, pending: null, cooldownUntilStep: 0 };
    assets.set(a, s);
  }
  return s;
}

// --- own ledger, mirroring the replay engine exactly ---
let balance: bigint = 1_000_000_000_000n; // pBTC, starts at 1 BTC
let peakEquity: bigint = balance;
let stepCount = 0;
let lastStepT: number | null = null;
let guardUntilStep = 0;

function equity(): bigint {
  let e = balance;
  for (const s of assets.values()) {
    if (s.pos > 0n && s.lastClose !== null) e += (s.pos * s.lastClose) / 1_000_000_000_000n;
  }
  return e;
}

function settlePending(s: AssetState, t: number, open: bigint): void {
  if (s.pending === null) return;
  const p = s.pending;
  s.pending = null;
  if (t !== p.t + STEP_MS) return; // no candle next step: order rejected, nothing changes
  if (p.side === 'buy') {
    const qty = ((p.spend * 9970n) / 10000n) * 1_000_000_000_000n / open;
    if (qty > 0n) {
      s.pos += qty;
      balance -= p.spend;
    }
    // qty floors to 0: rejected at the fill, takes no BTC
  } else {
    if (s.pos <= 0n) return;
    const want = (p.spend * 1_000_000_000_000n) / (s.lastClose ?? open);
    const qty = want >= s.pos ? s.pos : want;
    if (qty <= 0n) return;
    const proceeds = ((qty * open) / 1_000_000_000_000n) * 9970n / 10000n;
    s.pos -= qty;
    balance += proceeds;
  }
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; high?: unknown; low?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const tNum = t as number;
  const openB = BigInt(open);
  const closeB = BigInt(close);
  if (lastStepT === null || tNum !== lastStepT) {
    stepCount += 1;
    lastStepT = tNum;
  }
  const s = assetState(asset as string);

  // 1. Settle the order decided on this asset's previous line (fills at this candle's open).
  settlePending(s, tNum, openB);
  s.lastClose = closeB;

  // 2. Update trend state on log close.
  const logClose = Math.log(Number(closeB));
  const kF = 2 / (EMA_FAST + 1);
  const kS = 2 / (EMA_SLOW + 1);
  s.emaFast = s.emaFast === null ? logClose : logClose * kF + s.emaFast * (1 - kF);
  s.emaSlow = s.emaSlow === null ? logClose : logClose * kS + s.emaSlow * (1 - kS);
  if (s.pos > 0n) {
    if (s.peakClose === null || closeB > s.peakClose) s.peakClose = closeB;
  }

  // 3. Equity, peak, drawdown guard.
  const e = equity();
  if (e > peakEquity) peakEquity = e;
  const guardTripped = e < (peakEquity * 95n) / 100n;
  if (guardTripped && stepCount > guardUntilStep) guardUntilStep = stepCount + GUARD_PAUSE_STEPS;
  const guardActive = stepCount <= guardUntilStep;

  const trend = (s.emaFast as number) - (s.emaSlow as number);

  // 4. Sell logic (holding).
  if (s.pos > 0n && s.pending === null) {
    const entry = s.entryClose;
    const stopNum = 1000n - BigInt(Math.round(STOP_PCT * 1000));
    const stopHit = entry !== null && closeB < (entry * stopNum) / 1000n;
    const trailNum = 100n - BigInt(Math.round(TRAIL_PCT * 100));
    const trailHit = s.peakClose !== null && closeB < (s.peakClose * trailNum) / 100n;
    const flipHit = trend < SELL_TREND;
    if (stopHit || trailHit || flipHit || guardTripped) {
      s.pending = { side: 'sell', t: tNum, spend: e, pct: 100 };
      s.cooldownUntilStep = stepCount + REBUY_COOLDOWN;
      s.entryClose = null;
      s.peakClose = null;
      return { action: 'sell', pct: 100 };
    }
    return HOLD;
  }

  // 5. Buy logic (not holding).
  if (s.pos === 0n && s.pending === null) {
    if (guardActive) return HOLD;
    if (stepCount > NO_BUY_AFTER_STEP) return HOLD;
    if (stepCount < s.cooldownUntilStep) return HOLD;
    const aboveFast = logClose > (s.emaFast as number);
    if (trend > BUY_TREND && aboveFast) {
      // Size 30% of equity, but never more than the BTC balance on hand.
      let spend = (e * BigInt(BUY_PCT)) / 100n;
      if (spend > balance) spend = balance;
      if (spend < (e * 20n) / 100n) return HOLD; // below the 20% minimum trade size
      s.pending = { side: 'buy', t: tNum, spend, pct: BUY_PCT };
      s.entryClose = closeB;
      s.peakClose = closeB;
      return { action: 'buy', pct: BUY_PCT };
    }
  }
  return HOLD;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
