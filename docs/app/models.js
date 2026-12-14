// Models the team can run on.
//
// chromeModel: Chrome's built-in on-device AI (Gemini Nano, Prompt API).
//   Free, private (nothing leaves the computer), no API key. Needs desktop
//   Chrome 148+ and a capable machine; the model downloads once (~GBs).
// demoModel: scripted replies for the sample messages, so anyone can see the
//   whole flow in any browser. Tools, approvals and data are real either way.

const LANG = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

/** 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported' */
export async function chromeStatus() {
  if (!("LanguageModel" in self)) return "unsupported";
  try {
    return await self.LanguageModel.availability(LANG);
  } catch {
    return "unavailable";
  }
}

/** Start the one-time model download. Must be called from a click. */
export async function downloadChromeModel(onProgress) {
  const s = await self.LanguageModel.create({
    ...LANG,
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => onProgress?.(e.loaded));
    },
  });
  s.destroy();
}

export const chromeModel = {
  id: "chrome",
  label: "Chrome AI (on this device)",
  async start(_agentId, system) {
    const session = await self.LanguageModel.create({
      ...LANG,
      initialPrompts: [{ role: "system", content: system }],
    });
    return {
      next: (input, schema) => session.prompt(input, { responseConstraint: schema }),
      destroy: () => session.destroy(),
    };
  },
};

// ---------------------------------------------------------------------------
// Demo model: each agent's script is a list of steps; a step may be a function
// of the last tool result so the demo reacts to the real data.

const emailIn = (text) => (text.match(/[\w.+-]+@[\w-]+\.[\w.]+/) ?? ["customer@example.com"])[0];
const lastResult = (input) => {
  const m = input.match(/^Result of \w+: ([\s\S]*?)\n\nWhat is your next action\?$/);
  try { return m ? JSON.parse(m[1]) : undefined; } catch { return undefined; }
};
const act = (action, args = {}) => ({ action, args });

function scenarioFor(text) {
  const t = text.toLowerCase();
  if (/heat pump|replace .*ac|quote|how much|price/.test(t)) return "quote";
  if (/filter|how often|question|\?$/.test(t) && !/died|no heat|freez|broke/.test(t)) return "question";
  if (/died|no heat|freez|broke|not working|cold|gas/.test(t)) return "emergency";
  return "other";
}

const SCRIPTS = {
  emergency: (email) => ({
    frontdesk: [
      act("find_customer", { email }),
      (r) => act("ask_scheduler", { request: `URGENT: no heat. Customer ${r?.name ?? email} (${email}), ${r?.address ?? "address on file"}. Equipment: ${r?.equipment ?? "unknown"}.` }),
      (r) => act("send_email", {
        to: email,
        subject: "A technician is on the way",
        body: `Hi, we're treating this as an emergency. ${r?.scheduler ?? "We are booking the first open slot."}\n\nIf you ever smell gas, leave the house and call NW Natural at 800-882-3377 from outside.\n\nNorthwind HVAC`,
      }),
      act("finish", { answer: "Emergency: booked the first open slot and emailed the customer." }),
    ],
    scheduler: [
      act("list_open_slots"),
      (r) => r?.[0]
        ? act("book_visit", { slot_id: r[0].id, customer_email: email, job: "No heat: furnace diagnosis", urgent: true })
        : act("finish", { answer: "No open slots this week. A person must call the customer." }),
      (r) => act("finish", { answer: r?.booked ? `Booked ${r.start} with ${r.tech} (${r.slot}).` : "Could not book a slot." }),
    ],
  }),
  quote: (email) => ({
    frontdesk: [
      act("find_customer", { email }),
      (r) => act("ask_estimator", { request: `Quote for ${email}: replace a ${r?.equipment ?? "old"} AC with a heat pump, including removal of the old AC.` }),
      (r) => act("send_email", {
        to: email,
        subject: "Your heat pump quote",
        body: `Hi, here is your quote: ${r?.estimator ?? "see attached"}\n\nEnergy Trust of Oregon rebates may lower it, and we file the paperwork. Reply to book a free on-site check.\n\nNorthwind HVAC`,
      }),
      act("finish", { answer: "Quote prepared, approved and emailed." }),
    ],
    estimator: [
      act("get_price", { item: "heat pump" }),
      act("get_price", { item: "old AC removal" }),
      act("create_quote", { customer_email: email, items: ["Heat pump, 3-ton, installed", "Old AC removal"] }),
      (r) => act("finish", { answer: r?.created ? `Quote ${r.id}: ${r.lines.map((l) => `${l.item} $${l.price.toLocaleString()}`).join(" + ")} = $${r.total.toLocaleString()}.` : "The quote was not created." }),
    ],
  }),
  question: (email, text) => ({
    frontdesk: [
      act("find_customer", { email }),
      act("ask_support", { request: text }),
      (r) => act("send_email", { to: email, subject: "Re: your question", body: `Hi, ${r?.support ?? ""}\n\nNorthwind HVAC` }),
      act("finish", { answer: "Answered from the knowledge base and emailed the customer." }),
    ],
    support: [
      act("search_kb", { query: text }),
      (r) => act("finish", { answer: Array.isArray(r) && r.length ? r[0].text : "Our knowledge base doesn't cover this; a person will follow up." }),
    ],
  }),
  other: (email) => ({
    frontdesk: [
      act("find_customer", { email }),
      act("send_email", { to: email, subject: "We got your message", body: "Hi, thanks for writing. A member of our team will get back to you today.\n\nNorthwind HVAC" }),
      act("finish", { answer: "Not a sample scenario: acknowledged and left for a person. Turn on Chrome AI to handle any message." }),
    ],
  }),
};

export function createDemoModel() {
  let script = null;
  return {
    id: "demo",
    label: "Demo (scripted replies)",
    async start(agentId, _system, task) {
      if (agentId === "frontdesk") {
        const text = task.replace(/^.*?:\s*/, "");
        script = SCRIPTS[scenarioFor(task)](emailIn(task), text);
      }
      const steps = script?.[agentId] ?? [act("finish", { answer: "(no demo script for this agent)" })];
      let i = 0;
      return {
        next: async (input) => {
          await new Promise((r) => setTimeout(r, 250)); // feel of a real model
          const step = steps[Math.min(i++, steps.length - 1)];
          return JSON.stringify(typeof step === "function" ? step(lastResult(input)) : step);
        },
        destroy() {},
      };
    },
  };
}
