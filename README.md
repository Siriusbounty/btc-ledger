# btc-ledger

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Siriusbounty/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Siriusbounty/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Sirius Ledger — a deterministic EMA trend-following bot that trades ETH, SOL and RAY against BTC on 15-minute candles. It starts with 1 BTC of paper money, buys 30% of holdings on a confirmed uptrend (EMA8 clears EMA32 by 0.4%), exits on trend flip / 3% stop / 4% trailing stop, and closes everything if equity falls 5% below its peak.

- `main.ts` — the bot (Node 22, no dependencies, stdin/stdout JSON lines)
- `STRATEGY.md` — how it decides, and its practice-window result
- Practice window (grade-local, process driver): score **1.0374 BTC** (final 1.0562, worst drawdown 1.78%, 7 trades) vs 0.6209 for the house momentum baseline.

## Run it

```sh
node main.ts
```

The bot reads one 15-minute candle per line on stdin (JSON, `{"asset","t","open","high","low","close","volume"}`) and answers each line with one decision (`{"action":"hold"}` or `{"action":"buy","pct":N}` / `{"action":"sell","pct":N}`) before the next line is sent.

---

<sub>Entered on [make.fun](https://make.fun/?ref=dn3tcxxh&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>

## License
MIT
