// The agent team, its tools and the loop that runs it. Plain browser JavaScript,
// no build step. The model is pluggable (see models.js).
//
// Rules that matter are enforced here in code, not left to the model:
// prices come only from the price list, quotes over the limit and every email
// wait for a person, and only free slots can be booked.

const SAMPLE = {
  en: {
    client: {
      name: "Northwind HVAC",
      does: "They install, repair and service heating and air-conditioning systems for homes in Portland, Oregon.",
      audience: "Homeowners, often stressed because their heat or AC just stopped working.",
      tone: "Warm, plain and quick. No jargon.",
      policies: [
        "No heat when it is below 40°F outside, or a gas smell, is an emergency: tell gas-smell callers to leave the house and call the gas company first.",
        "Never quote a price that is not in the price list. Final prices are confirmed on site.",
        "Never promise a time slot that the calendar does not show as free.",
      ],
      quoteApprovalLimit: 2000,
      currency: { symbol: "$", before: true },
      locale: "en-US",
    },
    customers: [
      { email: "dana@example.com", name: "Dana Ortiz", address: "412 SE Alder St, Portland", equipment: "Gas furnace (2009), central AC (2015)", history: ["2025-10: furnace tune-up"] },
      { email: "sam@example.com", name: "Sam Lee", address: "88 NE Going St, Portland", equipment: "Central AC (2004), electric baseboard heat", history: [] },
    ],
    slots: [
      { id: "S1", start: "Mon 08:00", tech: "Ray" },
      { id: "S2", start: "Mon 13:00", tech: "Ana" },
      { id: "S3", start: "Tue 09:00", tech: "Ray" },
      { id: "S4", start: "Wed 10:00", tech: "Ana" },
    ],
    prices: [
      { item: "Diagnostic visit", price: 129 },
      { item: "Emergency after-hours fee", price: 150 },
      { item: "Furnace tune-up", price: 149 },
      { item: "Heat pump, 3-ton, installed", price: 8900 },
      { item: "Old AC removal", price: 350 },
      { item: "Thermostat, smart, installed", price: 320 },
    ],
    kb: [
      { title: "Furnace filters", text: "Change 1-inch furnace filters every 1-3 months; 4-inch media filters every 6-12 months." },
      { title: "Gas smell", text: "If you smell gas, leave the house, then call NW Natural at 800-882-3377 from outside." },
      { title: "Heat pump rebates", text: "Energy Trust of Oregon offers heat pump rebates; we file the paperwork for you." },
    ],
  },
  fr: {
    client: {
      name: "Atlas Clim",
      does: "Ils installent, réparent et entretiennent la climatisation et le chauffage des maisons et appartements à Casablanca.",
      audience: "Des particuliers, souvent pressés parce que leur clim ou leur chauffage vient de lâcher.",
      tone: "Chaleureux, simple et rapide. Pas de jargon. Vouvoiement.",
      policies: [
        "Une clim en panne par forte chaleur (plus de 38°C) chez une personne âgée, un bébé ou un malade, ou une odeur de gaz, est une urgence. En cas d'odeur de gaz, dire d'abord de sortir, d'aérer, de fermer la bouteille et d'appeler la Protection civile au 15.",
        "Ne jamais donner un prix qui n'est pas dans la grille tarifaire. Les prix définitifs sont confirmés sur place.",
        "Ne jamais promettre un créneau que le planning ne montre pas comme libre.",
      ],
      quoteApprovalLimit: 5000,
      currency: { symbol: "DH", before: false },
      locale: "fr-FR",
    },
    customers: [
      { email: "salma@example.com", name: "Salma Bennani", address: "27 rue Ibn Battouta, Maârif, Casablanca", equipment: "Climatiseur split 12 000 BTU (2016), chauffe-eau à gaz", history: ["2025-06 : entretien clim"] },
      { email: "karim@example.com", name: "Karim Alaoui", address: "14 boulevard d'Anfa, Casablanca", equipment: "Vieux climatiseur fenêtre (2008)", history: [] },
    ],
    slots: [
      { id: "S1", start: "Lun 08:00", tech: "Youssef" },
      { id: "S2", start: "Lun 14:00", tech: "Imane" },
      { id: "S3", start: "Mar 09:00", tech: "Youssef" },
      { id: "S4", start: "Mer 10:00", tech: "Imane" },
    ],
    prices: [
      { item: "Visite de diagnostic", price: 300 },
      { item: "Frais d'urgence (soir et week-end)", price: 250 },
      { item: "Entretien climatiseur", price: 400 },
      { item: "Pompe à chaleur réversible 18 000 BTU, posée", price: 14500 },
      { item: "Dépose de l'ancien climatiseur", price: 500 },
      { item: "Thermostat connecté, posé", price: 1200 },
    ],
    kb: [
      { title: "Filtres de clim", text: "Nettoyez les filtres de la clim tous les mois en été, toutes les deux semaines s'il y a beaucoup de poussière." },
      { title: "Odeur de gaz", text: "En cas d'odeur de gaz : sortez, aérez, fermez la bouteille de gaz et appelez la Protection civile au 15 depuis l'extérieur." },
      { title: "Économies d'énergie", text: "Une pompe à chaleur réversible chauffe en hiver, refroidit en été et consomme jusqu'à 40 % de moins qu'un vieux climatiseur." },
    ],
  },
};

export function defaultData(lang) {
  return JSON.parse(JSON.stringify({ ...SAMPLE[lang] ?? SAMPLE.en, quotes: [], outbox: [] }));
}

export function formatMoney(n, client) {
  const c = client?.currency ?? { symbol: "$", before: true };
  const num = Number(n).toLocaleString(client?.locale || undefined);
  return c.before ? `${c.symbol}${num}` : `${num} ${c.symbol}`;
}

export const AGENTS = {
  frontdesk: {
    tools: ["find_customer", "ask_scheduler", "ask_estimator", "ask_support", "send_email"],
    role: {
      en: `You are the front desk. You read each customer message and get it handled.
Steps: 1) find_customer with their email. 2) Ask the right teammate: ask_scheduler to book a visit
(write URGENT for emergencies), ask_estimator for prices, ask_support for questions. 3) send_email to
the customer with what happens next, using only facts from the results. 4) finish.`,
      fr: `Tu es l'accueil. Tu lis chaque message client et tu le fais traiter.
Étapes : 1) find_customer avec son e-mail. 2) Demande au bon collègue : ask_scheduler pour réserver une
intervention (écris URGENT pour une urgence), ask_estimator pour les prix, ask_support pour les questions.
3) send_email au client pour dire la suite, uniquement avec des faits tirés des résultats. 4) finish.`,
    },
  },
  scheduler: {
    tools: ["list_open_slots", "book_visit"],
    role: {
      en: `You book service visits. Steps: 1) list_open_slots. 2) book_visit in the earliest slot that suits
the customer (URGENT jobs take the first open slot). 3) finish with the booked time and technician.`,
      fr: `Tu réserves les interventions. Étapes : 1) list_open_slots. 2) book_visit dans le premier créneau qui
convient au client (une URGENCE prend le premier créneau libre). 3) finish avec l'heure et le technicien.`,
    },
  },
  estimator: {
    tools: ["get_price", "create_quote"],
    role: {
      en: `You prepare price quotes. Steps: 1) get_price for each item or service needed.
2) create_quote with the exact item names from the price list. 3) finish with the quote id and total.`,
      fr: `Tu prépares les devis. Étapes : 1) get_price pour chaque article ou prestation nécessaire.
2) create_quote avec les noms exacts de la grille tarifaire. 3) finish avec le numéro du devis et le total.`,
    },
  },
  support: {
    tools: ["search_kb"],
    role: {
      en: `You answer customer questions. Steps: 1) search_kb. 2) finish with the answer, using only what
the knowledge base says. If it has no answer, say so.`,
      fr: `Tu réponds aux questions des clients. Étapes : 1) search_kb. 2) finish avec la réponse, uniquement à
partir de la base de connaissances. Si elle ne contient pas la réponse, dis-le.`,
    },
  },
};

const MAX_STEPS = 8;
const short = (v, n = 600) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n) + "…" : s;
};
// Lowercase, accents removed, punctuation to spaces: "Dépose" matches "depose".
export const norm = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const L = (lang, en, fr) => (lang === "fr" ? fr : en);

/** Tools, bound to the client's data and the run's hooks. */
function makeTools(db, ctx) {
  const lang = ctx.lang ?? "en";
  const limit = Number(db.client.quoteApprovalLimit ?? 2000);
  const money = (n) => formatMoney(n, db.client);
  const findPrice = (name) => {
    const q = norm(name);
    return db.prices.find((p) => norm(p.item) === q) ??
      db.prices.find((p) => norm(p.item).includes(q) || q.includes(norm(p.item)));
  };

  return {
    find_customer: {
      help: L(lang, 'Find a customer by email. args: {"email": "..."}', 'Trouver un client par e-mail. args : {"email": "..."}'),
      required: ["email"],
      run: ({ email }) => db.customers.find((c) => norm(c.email) === norm(email)) ?? { found: false, note: "Not a known customer yet." },
    },
    send_email: {
      help: L(lang, 'Email the customer. A person approves it first. args: {"to": "...", "subject": "...", "body": "..."}',
        'Envoyer un e-mail au client. Une personne le valide d\'abord. args : {"to": "...", "subject": "...", "body": "..."}'),
      required: ["to", "subject", "body"],
      approval: () => L(lang, "Every customer email is checked by a person first.", "Chaque e-mail client est relu par une personne avant l'envoi."),
      run: ({ to, subject, body }) => {
        db.outbox.push({ to, subject, body, at: new Date().toISOString() });
        return { sent: true };
      },
    },
    list_open_slots: {
      help: L(lang, "List open technician slots. args: {}", "Lister les créneaux libres des techniciens. args : {}"),
      required: [],
      run: () => db.slots.filter((s) => !s.bookedFor).map(({ id, start, tech }) => ({ id, start, tech })),
    },
    book_visit: {
      help: L(lang, 'Book a visit into an open slot. args: {"slot_id": "S1", "customer_email": "...", "job": "what to do", "urgent": true}',
        'Réserver une intervention dans un créneau libre. args : {"slot_id": "S1", "customer_email": "...", "job": "travail à faire", "urgent": true}'),
      required: ["slot_id", "customer_email", "job"],
      run: ({ slot_id, customer_email, job, urgent }) => {
        const slot = db.slots.find((s) => norm(s.id) === norm(slot_id));
        if (!slot) return { booked: false, error: `There is no slot ${slot_id}. Use list_open_slots.` };
        if (slot.bookedFor) return { booked: false, error: `Slot ${slot.id} is already booked. Pick another.` };
        Object.assign(slot, { bookedFor: customer_email, job, urgent: Boolean(urgent) });
        return { booked: true, slot: slot.id, start: slot.start, tech: slot.tech };
      },
    },
    get_price: {
      help: L(lang, 'Look up an item on the price list. args: {"item": "..."}', 'Chercher un article dans la grille tarifaire. args : {"item": "..."}'),
      required: ["item"],
      run: ({ item }) => {
        const words = norm(item).split(" ").filter((w) => w.length > 2);
        const hits = db.prices.filter((p) => words.some((w) => norm(p.item).includes(w)));
        return hits.length ? hits : { found: false, price_list: db.prices.map((p) => p.item) };
      },
    },
    create_quote: {
      help: L(lang,
        `Create a quote from price-list items. args: {"customer_email": "...", "items": ["exact item name", ...]}. Quotes over ${money(limit)} need a manager's approval.`,
        `Créer un devis à partir de la grille tarifaire. args : {"customer_email": "...", "items": ["nom exact de l'article", ...]}. Au-delà de ${money(limit)}, un responsable doit valider.`),
      required: ["customer_email", "items"],
      prepare: ({ customer_email, items }) => {
        const names = Array.isArray(items) ? items : [items];
        const lines = [], unknown = [];
        for (const n of names) {
          const name = typeof n === "object" && n ? n.item ?? n.name : n;
          const p = findPrice(name);
          p ? lines.push({ item: p.item, price: p.price }) : unknown.push(String(name));
        }
        return { customer_email, lines, unknown, total: lines.reduce((s, l) => s + l.price, 0) };
      },
      approval: (q) => (q.total > limit
        ? L(lang, `Quote total ${money(q.total)} is over the ${money(limit)} limit.`, `Le total du devis (${money(q.total)}) dépasse le plafond de ${money(limit)}.`)
        : false),
      run: (q) => {
        if (q.unknown.length) return { created: false, error: `Not on the price list: ${q.unknown.join(", ")}. Use get_price.` };
        if (!q.lines.length) return { created: false, error: "No items. Use get_price first." };
        const quote = { id: `Q-${1000 + db.quotes.length + 1}`, customer_email: q.customer_email, lines: q.lines, total: q.total, at: new Date().toISOString() };
        db.quotes.push(quote);
        return { created: true, id: quote.id, lines: q.lines, total: q.total, total_text: money(q.total) };
      },
    },
    search_kb: {
      help: L(lang, 'Search the knowledge base. args: {"query": "..."}', 'Chercher dans la base de connaissances. args : {"query": "..."}'),
      required: ["query"],
      run: ({ query }) => {
        const words = norm(query).split(" ").filter((w) => w.length > 3);
        const hits = db.kb.filter((a) => words.some((w) => norm(a.title + " " + a.text).includes(w))).slice(0, 3);
        return hits.length ? hits : { found: false };
      },
    },
    ...Object.fromEntries(
      ["scheduler", "estimator", "support"].map((id) => [
        `ask_${id}`,
        {
          help: L(lang, `Hand a job to the ${id}. args: {"request": "everything they need to know"}`,
            `Confier un travail au collègue ${id}. args : {"request": "tout ce qu'il doit savoir"}`),
          required: ["request"],
          run: async ({ request }, depth) => ({ [id]: await runAgent(id, request, db, ctx, depth + 1) }),
        },
      ]),
    ),
  };
}

export function systemPrompt(agentId, db, { usesTools = false, lang = "en" } = {}) {
  const c = db.client;
  const tools = makeTools(db, { lang });
  const agent = AGENTS[agentId];
  const fr = lang === "fr";
  return [
    `Agent: ${agentId}`,
    fr ? `Tu travailles pour ${c.name}. ${c.does}` : `You work for ${c.name}. ${c.does}`,
    c.audience && `${fr ? "Clients" : "Customers"}: ${c.audience}`,
    c.tone && `${fr ? "Ton" : "Tone"}: ${c.tone}`,
    c.policies?.length && `${fr ? "Règles de l'entreprise (à ne jamais enfreindre)" : "Company rules (never break these)"}:\n${c.policies.map((p) => `- ${p}`).join("\n")}`,
    agent.role[lang] ?? agent.role.en,
    fr
      ? `${usesTools ? "Agis en appelant un outil à la fois" : 'Réponds uniquement en JSON : {"action": "<action>", "args": {...}}. Une action par réponse'}. Après chaque action, tu reçois son résultat.
N'invente jamais de clients, de prix, de créneaux ni de faits : utilise les résultats. Écris aux clients en français.
Actions :`
      : `${usesTools ? "Act by calling one tool at a time" : 'Reply with JSON only: {"action": "<action>", "args": {...}}. One action per reply'}. After each action you get its result.
Never invent customers, prices, slots or facts: use the results.
Actions:`,
  ].filter(Boolean).join("\n\n") + "\n" +
    agent.tools.map((t) => `- ${t}: ${tools[t].help}`).join("\n") + "\n" +
    (fr ? '- finish: Tu as terminé. args : {"answer": "court résumé de ce que tu as fait"}'
        : '- finish: You are done. args: {"answer": "short summary of what you did"}');
}

export function actionSchema(agentId) {
  return {
    type: "object",
    properties: {
      action: { type: "string", enum: [...AGENTS[agentId].tools, "finish"] },
      args: { type: "object" },
    },
    required: ["action", "args"],
  };
}

/**
 * Run one agent on a task until it finishes.
 * ctx = { model, lang, log(event), approve(request) => Promise<{approved, by, reason}>, save() }.
 * Returns the agent's final answer.
 */
export async function runAgent(agentId, task, db, ctx, depth = 0) {
  const tools = makeTools(db, ctx);
  const agent = AGENTS[agentId];
  ctx.log({ type: "start", agent: agentId, text: task, depth });
  const system = systemPrompt(agentId, db, { usesTools: ctx.model.usesTools, lang: ctx.lang });
  const session = await ctx.model.start(agentId, system, task);
  let input = `Task: ${task}\n\nWhat is your first action?`;

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      let raw, reply;
      try {
        raw = await session.next(input, actionSchema(agentId));
        reply = JSON.parse(raw);
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        if (raw === undefined) throw err; // the model itself failed
        input = `That was not valid JSON. Reply with {"action": "...", "args": {...}} only.`;
        continue;
      }
      const { action, args = {} } = reply ?? {};

      if (action === "finish") {
        const answer = String(args.answer ?? args.summary ?? args.text ?? "Done.");
        ctx.log({ type: "finish", agent: agentId, text: answer, depth });
        return answer;
      }
      const tool = agent.tools.includes(action) ? tools[action] : undefined;
      if (!tool) {
        input = `"${action}" is not one of your actions. Use one of: ${[...agent.tools, "finish"].join(", ")}.`;
        continue;
      }
      const missing = tool.required.filter((k) => args[k] === undefined || args[k] === "");
      if (missing.length) {
        input = `${action} needs: ${missing.join(", ")}. ${tool.help}`;
        continue;
      }

      const prepared = tool.prepare ? tool.prepare(args) : args;
      const reason = tool.approval?.(prepared);
      if (reason) {
        ctx.log({ type: "approval", agent: agentId, tool: action, args: prepared, reason, depth });
        const decision = await ctx.approve({ agent: agentId, tool: action, args: prepared, reason });
        ctx.log({ type: "decision", agent: agentId, tool: action, ...decision, depth });
        if (!decision.approved) {
          input = `A person declined ${action}${decision.reason ? `: ${decision.reason}` : ""}. Do not retry it. Decide your next action (usually finish and say it was declined).`;
          continue;
        }
      }

      if (!action.startsWith("ask_")) ctx.log({ type: "tool", agent: agentId, tool: action, args: prepared, depth });
      let result;
      try {
        result = await tool.run(prepared, depth);
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        result = { error: String(err?.message ?? err) };
      }
      ctx.log({ type: "result", agent: agentId, tool: action, result, depth });
      ctx.save?.();
      input = `Result of ${action}: ${short(result)}\n\nWhat is your next action?`;
    }
    const msg = `Stopped after ${MAX_STEPS} steps without finishing.`;
    ctx.log({ type: "finish", agent: agentId, text: msg, depth, stuck: true });
    return msg;
  } finally {
    session.destroy?.();
  }
}
