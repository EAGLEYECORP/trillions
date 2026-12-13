// Usage:
//   node src/cli.ts verify <record.json> [--trust <witnessPublicKey>]...
//   node src/cli.ts evidence <record.json> <paymentId> [--trust <witnessPublicKey>]...

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { buildEvidence } from "./evidence.ts";
import type { AetherRecord } from "./types.ts";
import { verifyRecord } from "./verify.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { trust: { type: "string", multiple: true } },
});
const [command, file, paymentId] = positionals;
const usage =
  "Usage:\n  node src/cli.ts verify <record.json> [--trust <key>]\n  node src/cli.ts evidence <record.json> <paymentId> [--trust <key>]";

if (!file || (command !== "verify" && command !== "evidence")) {
  console.error(usage);
  process.exit(2);
}

const record = JSON.parse(readFileSync(file, "utf8")) as AetherRecord;
const opts = { trustedWitnesses: values.trust };

if (command === "verify") {
  const v = verifyRecord(record, opts);
  console.log(JSON.stringify({ ...v, mandate: v.mandate?.id ?? null }, null, 2));
  process.exit(v.valid ? 0 : 1);
} else {
  if (!paymentId) {
    console.error(usage);
    process.exit(2);
  }
  const ev = buildEvidence(record, paymentId, opts);
  console.log(ev.markdown);
  process.exit(ev.finding === "AUTHORIZED" ? 0 : 1);
}
