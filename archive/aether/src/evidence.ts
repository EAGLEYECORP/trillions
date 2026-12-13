// Turns a record into a dispute evidence package for one payment: what the
// person asked for, what the agent was allowed to do, what it did, and whether
// it stayed inside its mandate. Readable by a human reviewer, attachable to a
// chargeback response.

import type { AetherRecord } from "./types.ts";
import { type Verification, verifyRecord } from "./verify.ts";

export type Finding =
  | "AUTHORIZED" // valid record, payment inside the mandate
  | "OUTSIDE_MANDATE" // valid record, the agent paid (or claimed it could) beyond the mandate
  | "BLOCKED" // valid record, payment was outside the mandate and the agent did not make it
  | "RECORD_INVALID" // record fails verification; it cannot be relied on
  | "NOT_FOUND";

export type EvidencePackage = {
  finding: Finding;
  paymentId: string;
  verification: Verification;
  markdown: string;
};

const money = (minor: number, currency: string) =>
  `${(minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

export function buildEvidence(
  record: AetherRecord,
  paymentId: string,
  opts: { trustedWitnesses?: string[] } = {},
): EvidencePackage {
  const v = verifyRecord(record, opts);
  const verdict = v.payments.find((p) => p.paymentId === paymentId);
  const finding: Finding = !v.valid
    ? "RECORD_INVALID"
    : !verdict
      ? "NOT_FOUND"
      : verdict.withinMandate
        ? "AUTHORIZED"
        : verdict.completed || verdict.agentClaimedAllowed
          ? "OUTSIDE_MANDATE"
          : "BLOCKED";

  const out: string[] = [];
  out.push(`# Aether evidence: payment ${paymentId}`, "");
  const headline: Record<Finding, string> = {
    AUTHORIZED: "✅ **Authorized.** The payment was inside the mandate the account holder signed.",
    OUTSIDE_MANDATE: "❌ **Outside the mandate.** The agent paid beyond what the account holder authorized.",
    BLOCKED: "🛑 **Blocked.** The agent requested this payment, the mandate refused it, and no payment was completed.",
    RECORD_INVALID: "⚠️ **Record invalid.** The record fails verification and should not be relied on.",
    NOT_FOUND: "⚠️ **Payment not found** in this record.",
  };
  out.push(headline[finding], "");

  const m = v.mandate;
  if (m) {
    const c = m.constraints;
    out.push("## What the account holder asked for", "");
    out.push(`> ${m.intent}`, "");
    out.push(`- Principal: ${m.principal.name ?? m.principal.id} (signed ${m.issuedAt})`);
    out.push(`- Agent: ${m.agent.name ?? m.agent.id}`);
    if (c.maxPerPayment !== undefined) out.push(`- Max per payment: ${money(c.maxPerPayment, c.currency)}`);
    if (c.maxTotal !== undefined) out.push(`- Max total: ${money(c.maxTotal, c.currency)}`);
    if (c.allowedCategories) out.push(`- Allowed categories: ${c.allowedCategories.join(", ")}`);
    if (c.allowedMerchants) out.push(`- Allowed merchants: ${c.allowedMerchants.join(", ")}`);
    if (c.expiresAt) out.push(`- Expires: ${c.expiresAt}`);
    out.push("");
  }

  if (verdict) {
    out.push("## What the agent did", "");
    out.push("| # | Time | Event |", "|---|---|---|");
    for (const e of record.events) {
      if (e.seq > verdict.seq + 1 && !(e.body.kind === "outcome" && e.body.paymentId === paymentId)) continue;
      let text = "";
      switch (e.body.kind) {
        case "mandate":
          text = "Mandate received";
          break;
        case "step":
          text = e.body.summary + (e.body.reasoning ? ` — _${e.body.reasoning}_` : "");
          break;
        case "payment":
          text =
            `${e.body.paymentId === paymentId ? "**" : ""}Payment request ${money(e.body.amount, e.body.currency)} ` +
            `to ${e.body.merchant.name ?? e.body.merchant.id}` +
            `${e.body.policy.allowed ? "" : " (refused by policy)"}${e.body.paymentId === paymentId ? "**" : ""}`;
          break;
        case "outcome":
          text = `Outcome: ${e.body.status}${e.body.detail ? ` — ${e.body.detail}` : ""}`;
          break;
      }
      out.push(`| ${e.seq} | ${e.at} | ${text.replace(/\|/g, "\\|")} |`);
    }
    out.push("");
    if (verdict.violations.length) {
      out.push("## Mandate violations", "");
      for (const x of verdict.violations) out.push(`- ${x}`);
      out.push("");
    }
  }

  out.push("## Verification", "");
  out.push(`- Signatures, hash chain and mandate: ${v.valid ? "valid" : "INVALID"}`);
  for (const err of v.errors) out.push(`  - ${err}`);
  out.push(
    `- Witnessed: ${v.witnessedThroughSeq >= 0 ? `through event ${v.witnessedThroughSeq}` : "no"}` +
      (opts.trustedWitnesses ? ` (trusted witness: ${v.trustedWitness ? "yes" : "no"})` : ""),
  );
  out.push(`- Record id: ${record.recordId}`);

  return { finding, paymentId, verification: v, markdown: out.join("\n") };
}
