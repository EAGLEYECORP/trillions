// Models the team can run on.
//
// serverModel: Claude through the Trillions server. The client signs in with an
//   access code; the API key stays on the server. Works on any device.
// chromeModel: Chrome's built-in on-device AI (Gemini Nano, Prompt API).
//   Free and private, but needs desktop Chrome 148+ on a capable computer.
// demoModel: scripted replies for the sample messages, in any browser.
// Tools, approvals and data are real with every model.

import { norm } from "./team.js";

// ---------------------------------------------------------------------------
// Claude via the Trillions server

export function createServerModel(serverUrl, getCode) {
  return {
    id: "claude",
    usesTools: true,
    async start(_agentId, system) {
      // "- tool_name: what it does" lines from the instructions.
      const helps = Object.fromEntries([...system.matchAll(/^- (\w+): (.+)$/gm)].map((m) => [m[1], m[2]]));
      const messages = [];
      let pending = []; // tool_use ids waiting for a result

      return {
        async next(input, schema) {
          const tools = schema.properties.action.enum.map((name) => ({
            name,
            description: helps[name] ?? name,
            input_schema: name === "finish"
              ? { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] }
              : { type: "object" },
          }));
          messages.push(pending.length
            ? {
                role: "user",
                // All results in one message; only the first call was run.
                content: pending.map((id, i) => ({ type: "tool_result", tool_use_id: id, content: i === 0 ? input : "Not run: do one action at a time." })),
              }
            : { role: "user", content: input });
          pending = [];

          const res = await fetch(`${serverUrl()}/api/agent`, {
            method: "POST",
            headers: { authorization: `Bearer ${getCode()}`, "content-type": "application/json" },
            body: JSON.stringify({ system, tools, messages }),
          });
          const out = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(out.error || `Server error ${res.status}`);

          messages.push({ role: "assistant", content: out.content }); // kept unchanged
          if (out.stop_reason === "refusal") {
            return JSON.stringify({ action: "finish", args: { answer: "The AI declined this one. A person should handle it." } });
          }
          const calls = out.content.filter((b) => b.type === "tool_use");
          if (!calls.length) {
            const text = out.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
            return JSON.stringify({ action: "finish", args: { answer: text || "Done." } });
          }
          pending = calls.map((c) => c.id);
          return JSON.stringify({ action: calls[0].name, args: calls[0].input ?? {} });
        },
        destroy() {},
      };
    },
  };
}

/** Check an access code. Returns { client, usedToday, daily } or throws. */
export async function checkCode(serverUrl, code) {
  const res = await fetch(`${serverUrl}/api/check`, { headers: { authorization: `Bearer ${code}` } });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(out.error || `Server error ${res.status}`), { status: res.status });
  return out;
}

// ---------------------------------------------------------------------------
// Chrome's on-device AI

const chromeOpts = (lang) => ({
  expectedInputs: [{ type: "text", languages: [lang] }],
  expectedOutputs: [{ type: "text", languages: [lang] }],
});

/** 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported' */
export async function chromeStatus(lang) {
  if (!("LanguageModel" in self)) return "unsupported";
  try {
    return await self.LanguageModel.availability(chromeOpts(lang));
  } catch {
    return "unavailable";
  }
}

/** Start the one-time model download. Must be called from a click. */
export async function downloadChromeModel(lang, onProgress) {
  const s = await self.LanguageModel.create({
    ...chromeOpts(lang),
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => onProgress?.(e.loaded));
    },
  });
  s.destroy();
}

export function createChromeModel(lang) {
  return {
    id: "chrome",
    async start(_agentId, system) {
      const session = await self.LanguageModel.create({ ...chromeOpts(lang), initialPrompts: [{ role: "system", content: system }] });
      return {
        next: (input, schema) => session.prompt(input, { responseConstraint: schema }),
        destroy: () => session.destroy(),
      };
    },
  };
}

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
  const t = norm(text);
  const urgent = /died|no heat|freez|broke|not working|panne|lache|ne marche|urgent|respirer/.test(t);
  if (!urgent && /filter|filtre|how often|tous les combien/.test(t)) return "question";
  if (/heat pump|replace .*ac|quote|how much|price|pompe a chaleur|combien|prix|devis|tarif/.test(t)) return "quote";
  if (urgent || /gas|gaz/.test(t)) return "emergency";
  return "other";
}

const SCRIPTS = {
  en: {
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
        (r) => act("finish", { answer: r?.created ? `Quote ${r.id}: ${r.lines.map((l) => `${l.item} $${l.price.toLocaleString()}`).join(" + ")} = ${r.total_text}.` : "The quote was not created." }),
      ],
    }),
    question: (email, text) => ({
      frontdesk: [
        act("find_customer", { email }),
        act("ask_support", { request: text }),
        (r) => act("send_email", { to: email, subject: "Re: your question", body: `Hi,\n\n${r?.support ?? ""}\n\nNorthwind HVAC` }),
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
        act("finish", { answer: "Not a sample scenario: acknowledged and left for a person. Sign in to handle any message." }),
      ],
    }),
  },
  fr: {
    emergency: (email) => ({
      frontdesk: [
        act("find_customer", { email }),
        (r) => act("ask_scheduler", { request: `URGENT : clim en panne par forte chaleur. Client ${r?.name ?? email} (${email}), ${r?.address ?? "adresse au dossier"}. Équipement : ${r?.equipment ?? "inconnu"}.` }),
        (r) => act("send_email", {
          to: email,
          subject: "Un technicien arrive",
          body: `Bonjour,\n\nNous traitons votre demande en urgence. ${r?.scheduler ?? "Nous réservons le premier créneau libre."}\n\nEn attendant, gardez la personne âgée au frais : volets fermés, linge humide, beaucoup d'eau. En cas d'odeur de gaz, sortez, aérez, fermez la bouteille et appelez la Protection civile au 15.\n\nAtlas Clim`,
        }),
        act("finish", { answer: "Urgence : premier créneau réservé et e-mail envoyé au client." }),
      ],
      scheduler: [
        act("list_open_slots"),
        (r) => r?.[0]
          ? act("book_visit", { slot_id: r[0].id, customer_email: email, job: "Clim en panne par forte chaleur : diagnostic", urgent: true })
          : act("finish", { answer: "Aucun créneau libre cette semaine. Une personne doit appeler le client." }),
        (r) => act("finish", { answer: r?.booked ? `Réservé ${r.start} avec ${r.tech} (${r.slot}).` : "Impossible de réserver un créneau." }),
      ],
    }),
    quote: (email) => ({
      frontdesk: [
        act("find_customer", { email }),
        (r) => act("ask_estimator", { request: `Devis pour ${email} : remplacer ${r?.equipment ? `le ${r.equipment.toLowerCase()}` : "le vieux climatiseur"} par une pompe à chaleur réversible, dépose de l'ancien comprise.` }),
        (r) => act("send_email", {
          to: email,
          subject: "Votre devis pompe à chaleur",
          body: `Bonjour,\n\nVoici votre devis : ${r?.estimator ?? "voir ci-joint"}\n\nUne pompe à chaleur réversible chauffe en hiver, refroidit en été et consomme jusqu'à 40 % de moins. Répondez à ce message pour fixer une visite gratuite.\n\nAtlas Clim`,
        }),
        act("finish", { answer: "Devis préparé, validé et envoyé." }),
      ],
      estimator: [
        act("get_price", { item: "pompe à chaleur" }),
        act("get_price", { item: "dépose ancien climatiseur" }),
        act("create_quote", { customer_email: email, items: ["Pompe à chaleur réversible 18 000 BTU, posée", "Dépose de l'ancien climatiseur"] }),
        (r) => act("finish", { answer: r?.created ? `Devis ${r.id} : ${r.lines.map((l) => `${l.item} ${l.price.toLocaleString("fr-FR")} DH`).join(" + ")} = ${r.total_text}.` : "Le devis n'a pas été créé." }),
      ],
    }),
    question: (email, text) => ({
      frontdesk: [
        act("find_customer", { email }),
        act("ask_support", { request: text }),
        (r) => act("send_email", { to: email, subject: "Re : votre question", body: `Bonjour,\n\n${r?.support ?? ""}\n\nAtlas Clim` }),
        act("finish", { answer: "Réponse tirée de la base de connaissances et envoyée au client." }),
      ],
      support: [
        act("search_kb", { query: text }),
        (r) => act("finish", { answer: Array.isArray(r) && r.length ? r[0].text : "Notre base ne couvre pas ce point ; une personne va vous répondre." }),
      ],
    }),
    other: (email) => ({
      frontdesk: [
        act("find_customer", { email }),
        act("send_email", { to: email, subject: "Nous avons bien reçu votre message", body: "Bonjour,\n\nMerci pour votre message. Un membre de notre équipe vous répond aujourd'hui.\n\nAtlas Clim" }),
        act("finish", { answer: "Pas un scénario d'exemple : accusé de réception envoyé, à traiter par une personne. Connectez-vous pour traiter n'importe quel message." }),
      ],
    }),
  },
};

export function createDemoModel(lang) {
  const scripts = SCRIPTS[lang] ?? SCRIPTS.en;
  let script = null;
  return {
    id: "demo",
    async start(agentId, _system, task) {
      if (agentId === "frontdesk") {
        const text = task.replace(/^[^:]*?:\s*/, "").replace(/^[«'"\s]+|[»'"\s]+$/g, "");
        script = scripts[scenarioFor(task)](emailIn(task), text);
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
