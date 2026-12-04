# Strategy — Sirius Ledger (BTC Ledger v1)

## Idea
Ride confirmed altcoin trends against BTC, trade rarely, and let the drawdown guard —
not hope — decide the worst case. The score is `final BTC × (1 − worst drawdown)`, so a
10% drawdown costs exactly as much as a 10% gain earns. Every design choice below pays
for itself in fewer fees or a shallower drawdown.

## Signals (per asset: ETH, SOL, RAY, quoted in BTC, 15-minute candles)
- Trend: EMA(8) vs EMA(32) on log closes (~2h vs ~8h). A trend is "up" only when the
  fast EMA clears the slow EMA by more than 0.4% **and** the latest close is above the
  fast EMA. That 0.4% bar is the whole edge against whipsaw: on the practice window it
  cut the trade count from 25 to 9 and lifted the practice score from 0.995 to 1.035 BTC.
- Entry: buy 30% of total holdings (one position per asset, max ~90% invested). Size is
  capped by the BTC balance actually on hand, and a buy smaller than the 20% minimum
  trade size is skipped.
- Exit (sell 100%): fast EMA falls 0.1% below slow EMA (trend flipped), **or** close
  drops 3% below the entry close (stop), **or** close drops 4% below the highest close
  since entry (trailing stop). After a sell, the same asset may not be bought for 4 steps.
- No new buys in the last 8 steps of the window: a late buy fills, then gets force-sold
  at the end for a fee, with no time to earn it back.

## Own ledger + drawdown guard
The bot replays its own fills exactly as the engine does (fill at the next candle's
open, 0.3% fee, integer pBTC math with BigInt), so it always knows its BTC balance,
positions and equity. If equity falls 5% below its peak, every position is closed and
new buys pause for 24 steps (6h). The guard never fired on the practice window — it is
there for the final window, where the regime is unknown.

## What it does NOT do
No randomness, no clock, no network, no look-ahead: each decision is a pure function of
the candles seen so far, so two runs produce identical action logs. It never trades BTC
itself (quoted in BTC, BTC is always 1) and never uses high/low/volume beyond the close.

## Practice-window result (grade-local, --driver process)
- Score **1.0345 BTC** (final 1.0532 BTC, worst drawdown 1.78%, 9 trades, 0.0110 BTC fees)
- House momentum baseline on the same window: 0.6209 BTC (440 trades, 0.232 BTC fees)
- Hold (no trades) would score 1.0000 BTC but takes no prize; this bot beats hold by
  trading only confirmed trends.

## Risks
- The final window (11–14 Dec) is a different 3 days: a sharp alt sell-off could still
  cost a few percent before the exits trigger; the stops and guard bound that loss.
- A flat, choppy final window means few or no entries; the bot then finishes near 1.0 BTC.
