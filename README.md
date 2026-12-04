# Sirius Ledger — BTC Ledger bot

Entry for the make.fun bounty [BTC Ledger: Trade 14 Assets, Keep the Most BTC](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4).

A deterministic EMA trend-following bot that trades ETH, SOL and RAY against BTC on
15-minute candles. It starts with 1 BTC of paper money, buys 30% of holdings on a
confirmed uptrend (EMA8 clears EMA32 by 0.4%), exits on trend flip / 2.5% stop /
3% trailing stop, and closes everything if equity falls 5% below its peak.

- `main.ts` — the bot (Node 22, no dependencies, stdin/stdout JSON lines)
- `STRATEGY.md` — how it decides, and its practice-window result
- Practice window (grade-local, process driver): score **1.0345 BTC** (final 1.0532,
  worst drawdown 1.78%, 9 trades) vs 0.6209 for the house momentum baseline.

## License
MIT
