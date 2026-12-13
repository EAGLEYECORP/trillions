// Renders a HealthReport as Markdown that a founder can read in 30 seconds.

import type { HealthReport } from "./reconcile.ts";
import { dayToIso, fmt } from "./parse.ts";

export function renderReport(r: HealthReport): string {
  const out: string[] = [];
  const issueCount =
    r.missingDeposits.length + r.orphanDeposits.length + r.integrityIssues.length;
  const atRisk =
    r.missingDeposits.reduce((s, p) => s + p.amount, 0) +
    r.orphanDeposits.reduce((s, t) => s + t.amount, 0) +
    r.integrityIssues.reduce((s, i) => s + Math.abs(i.difference), 0);

  out.push("# Stripe Books Health Check", "");
  if (issueCount === 0) {
    out.push(`✅ **All ${r.matched.length} payouts tie out to your bank.**`, "");
  } else {
    out.push(
      `⚠️ **${issueCount} issue${issueCount === 1 ? "" : "s"} found, ${fmt(atRisk)} that your books likely get wrong.**`,
      "",
    );
  }
  out.push(
    `- Payouts matched to bank deposits: ${r.matched.length}`,
    `- Payouts missing from the bank: ${r.missingDeposits.length}`,
    `- Stripe deposits with no matching payout: ${r.orphanDeposits.length}`,
    `- Payouts that don't equal their transactions: ${r.integrityIssues.length}` +
      (r.payoutsChecked ? ` (of ${r.payoutsChecked} checked)` : " (no balance export given)"),
    "",
  );

  if (r.missingDeposits.length) {
    out.push("## Payouts Stripe says were paid, but no bank deposit was found", "");
    out.push("| Payout | Arrival | Amount |", "|---|---|---:|");
    for (const p of r.missingDeposits) {
      out.push(`| ${p.id} | ${dayToIso(p.arrivalDay)} | ${fmt(p.amount)} |`);
    }
    out.push("", "_Possible causes: paid to a different bank account, a bank export that stops too early, or a reversed payout._", "");
  }

  if (r.orphanDeposits.length) {
    out.push("## Bank deposits from Stripe with no matching payout", "");
    out.push("| Date | Description | Amount |", "|---|---|---:|");
    for (const t of r.orphanDeposits) {
      out.push(`| ${dayToIso(t.day)} | ${t.description} | ${fmt(t.amount)} |`);
    }
    out.push("", "_Possible causes: a second Stripe account, a missing payouts export period, or a manual payout._", "");
  }

  if (r.integrityIssues.length) {
    out.push("## Payouts that don't add up to their transactions", "");
    out.push("| Payout | Payout amount | Sum of transactions | Difference |", "|---|---:|---:|---:|");
    for (const i of r.integrityIssues) {
      out.push(
        `| ${i.payout.id} | ${fmt(i.payout.amount)} | ${fmt(i.settledNet)} | ${fmt(i.difference)} |`,
      );
    }
    out.push("", "_Usually an incomplete balance export, a reserve, or an adjustment that was never booked._", "");
  }

  if (r.summary) {
    const s = r.summary;
    out.push("## What your P&L should show for this period", "");
    out.push("| Line | Amount |", "|---|---:|");
    out.push(`| Gross sales (charges) | ${fmt(s.grossCharges)} |`);
    out.push(`| Refunds | ${fmt(s.refunds)} |`);
    out.push(`| Disputes and adjustments | ${fmt(s.disputes)} |`);
    if (s.other) out.push(`| Other Stripe activity | ${fmt(s.other)} |`);
    out.push(`| Stripe fees (an expense, not less revenue) | ${fmt(-s.fees)} |`);
    out.push(`| **Net to bank** | **${fmt(s.net)}** |`);
    out.push(
      "",
      "If your books record only the bank deposits as revenue, they understate revenue by the fees " +
        `(${fmt(s.fees)}) and hide refunds and disputes.`,
      "",
    );
  }

  out.push("---", "Want this fixed and kept fixed every month? Books closed 48 hours after month-end, $299/month.");
  return out.join("\n");
}
