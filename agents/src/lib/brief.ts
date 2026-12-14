// Every client gets the same short brief at the top of each agent's
// instructions: who the company is, who it serves, how to sound, and the rules
// no agent may break. Filled in from the intake call (see docs/PLAYBOOK.md).

export type Client = {
  name: string;
  does: string;
  audience?: string;
  tone?: string;
  policies?: string[];
};

export function clientBrief(client: Client) {
  const lines = [`You work for ${client.name}. ${client.does}`];
  if (client.audience) lines.push(`Customers: ${client.audience}`);
  if (client.tone) lines.push(`Tone: ${client.tone}`);
  if (client.policies?.length) {
    lines.push("Company rules (never break these):", ...client.policies.map((p) => `- ${p}`));
  }
  lines.push(
    "If a tool fails or something is unclear, say so plainly. Never invent facts, prices or bookings.",
  );
  const header = lines.join("\n");
  return (role: string) => `${header}\n\n${role.trim()}`;
}
