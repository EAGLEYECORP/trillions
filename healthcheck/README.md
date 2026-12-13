# Stripe Books Health Check

This is the first piece of the product, and also the free tool that brings in customers. It compares three exports and reports what the books get wrong:

1. **Stripe payouts → bank deposits.** Each paid payout is matched to a bank deposit with the same amount within ±3 days. Deposits described as Stripe are preferred over other deposits.
2. **Stripe deposits with no payout.** These usually mean a second Stripe account or a missing export period.
3. **Payout integrity.** Each payout must equal the net of the balance transactions it settled.
4. **P&L lines.** Gross charges, refunds, disputes and fees, so revenue is booked gross and fees as an expense.

No dependencies. Needs Node 22.18 or later, which runs TypeScript directly.

```bash
npm run demo     # run on the sample files
npm test         # 6 tests
node src/cli.ts --payouts payouts.csv --bank bank.csv --balance balance.csv [--window 3] [--json]
```

The CLI exits with code 1 when it finds issues, so you can use it in scripts.

## Getting the exports

- **Payouts:** Stripe Dashboard → Balances → Payouts → Export.
- **Balance (optional, enables checks 3 and 4):** an itemized balance or payout reconciliation export that includes `automatic_payout_id` (or a `payout` / `transfer` column).
- **Bank:** any CSV with a date column, a description column, and either `amount` or separate `credit` / `debit` columns. US (`MM/DD/YYYY`) and ISO dates both work.

Column names are matched case-insensitively against common aliases (see `src/reconcile.ts`). Add an alias there when a bank's export doesn't parse.

## Next steps (from docs/STRATEGY.md)

1. Run it on real exports from you and 10 founders, and add an alias for every format that breaks.
2. Put it behind a web page: drag in the CSVs and parse them in the browser, so nothing is stored.
3. Replace CSV upload with a Stripe restricted read-only key and Plaid, which turns it into the ingestion layer of the product.
4. Handle multi-currency payouts, payouts split across bank accounts and Stripe reserves.
