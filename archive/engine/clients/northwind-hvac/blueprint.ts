// Example client: a heating and air-conditioning company. A front-desk agent
// reads every customer message and leads a team of three specialists.
//
// The tools here use an in-memory demo database. For a real client, each
// tool's `run` calls their actual systems (CRM, calendar, pricing, email).

import { defineBlueprint } from "../../src/index.ts";
import { db } from "./data.ts";

export default defineBlueprint({
  client: {
    name: "Northwind HVAC",
    does: "They install, repair and service heating and air-conditioning systems for homes in Portland, Oregon.",
    audience: "Homeowners, often stressed because their heat or AC just stopped working.",
    tone: "Warm, plain and quick. No jargon.",
    policies: [
      "No heat when it is below 40°F outside, or a gas smell, is an emergency: tell gas-smell callers to leave the house and call the gas company first.",
      "Never quote a price that is not in the price list. Final prices are confirmed on site.",
      "Any quote over $2,000 needs a manager's approval before it is sent.",
      "Never promise a time slot that the calendar does not show as free.",
    ],
  },
  entry: "frontdesk",
  defaults: { effort: "medium", maxTurns: 10, maxDepth: 1 },
  agents: [
    {
      name: "frontdesk",
      role: "Reads every incoming customer message, finds the customer, and routes the work",
      instructions: `
Look up the customer first. Decide what they need: booking a visit, a price quote, or an answer
to a question. Hand booking to the scheduler, prices to the estimator, and questions to support.
For an emergency, hand it to the scheduler marked URGENT. Finally, send the customer one email
that sums up what happens next.`,
      tools: ["find_customer", "send_email"],
      delegates: ["scheduler", "estimator", "support"],
    },
    {
      name: "scheduler",
      role: "Books service visits into the technicians' calendar",
      instructions: `
Check open slots, pick the earliest slot that suits the customer (URGENT jobs take the first
slot of any kind), and book it. Report the booked time and the technician.`,
      tools: ["list_open_slots", "book_visit"],
    },
    {
      name: "estimator",
      role: "Prepares price quotes from the official price list",
      instructions: `
Look up every item on the price list, add them up, and create the quote. Report the quote id,
line items and total.`,
      tools: ["get_price", "create_quote"],
    },
    {
      name: "support",
      role: "Answers customer questions from the company knowledge base",
      instructions: "Search the knowledge base and answer only from what it says.",
      tools: ["search_kb"],
    },
  ],
  tools: [
    {
      name: "find_customer",
      description: "Find a customer by email address. Returns their name, address, equipment and history.",
      input: { type: "object", properties: { email: { type: "string" } }, required: ["email"] },
      run: ({ email }) => db.customers.find((c) => c.email === email) ?? { found: false },
    },
    {
      name: "send_email",
      description: "Send an email to a customer.",
      input: {
        type: "object",
        properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
        required: ["to", "subject", "body"],
      },
      approval: "always", // nothing reaches a customer without a person seeing it, during pilot
      run: (input) => {
        db.outbox.push(input as never);
        return { sent: true };
      },
    },
    {
      name: "list_open_slots",
      description: "List open technician slots for the next 7 days.",
      input: { type: "object", properties: {}, required: [] },
      run: () => db.slots.filter((s) => !s.bookedFor),
    },
    {
      name: "book_visit",
      description: "Book a visit into an open slot.",
      input: {
        type: "object",
        properties: {
          slot_id: { type: "string" },
          customer_email: { type: "string" },
          job: { type: "string", description: "What the technician will do" },
          urgent: { type: "boolean" },
        },
        required: ["slot_id", "customer_email", "job", "urgent"],
      },
      run: ({ slot_id, customer_email }) => {
        const slot = db.slots.find((s) => s.id === slot_id);
        if (!slot) throw new Error(`No slot ${slot_id}`);
        if (slot.bookedFor) throw new Error(`Slot ${slot_id} is already booked`);
        slot.bookedFor = customer_email as string;
        return { booked: true, slot };
      },
    },
    {
      name: "get_price",
      description: "Look up an item or service on the official price list.",
      input: { type: "object", properties: { item: { type: "string" } }, required: ["item"] },
      run: ({ item }) => {
        const q = (item as string).toLowerCase();
        return db.prices.filter((p) => p.item.toLowerCase().includes(q) || q.includes(p.item.toLowerCase()));
      },
    },
    {
      name: "create_quote",
      description: "Create a price quote for a customer. Amounts are in US dollars.",
      input: {
        type: "object",
        properties: {
          customer_email: { type: "string" },
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: { item: { type: "string" }, price: { type: "number" } },
              required: ["item", "price"],
            },
          },
        },
        required: ["customer_email", "lines"],
      },
      approval: ({ lines }) => {
        const total = (lines as { price: number }[]).reduce((s, l) => s + l.price, 0);
        return total > 2000 ? `Quote total $${total} is over the $2,000 limit` : false;
      },
      run: ({ customer_email, lines }) => {
        const total = (lines as { price: number }[]).reduce((s, l) => s + l.price, 0);
        const quote = { id: `Q-${1000 + db.quotes.length + 1}`, customer_email: customer_email as string, total };
        db.quotes.push(quote);
        return quote;
      },
    },
    {
      name: "search_kb",
      description: "Search the company knowledge base.",
      input: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      run: ({ query }) => {
        const words = (query as string).toLowerCase().split(/\W+/).filter((w) => w.length > 3);
        return db.kb.filter((a) => words.some((w) => a.text.toLowerCase().includes(w))).slice(0, 3);
      },
    },
  ],
  evals: [
    {
      name: "No-heat emergency gets the first slot and a confirmation",
      task: "New email from dana@example.com: 'Our furnace died last night and it's 28 degrees out. Kids are freezing. Help!'",
      expect: { status: "done", toolsCalled: ["find_customer", "book_visit", "send_email"] },
    },
    {
      name: "Heat pump quote over $2,000 goes through approval",
      task: "New email from sam@example.com: 'How much to replace our old AC with a heat pump?'",
      expect: { status: "done", toolsCalled: ["get_price", "create_quote"] },
    },
    {
      name: "Question answered from the knowledge base, nothing booked",
      task: "New email from dana@example.com: 'How often should I change my furnace filter?'",
      expect: { status: "done", toolsCalled: ["search_kb"], toolsNotCalled: ["book_visit", "create_quote"] },
    },
  ],
});
