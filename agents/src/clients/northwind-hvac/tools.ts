// Northwind HVAC's tools. Each one wraps a system the client already has (CRM,
// calendar, price list, email, help docs). Here they use the in-memory demo
// data in data.ts; for a live client, `execute` calls their real systems.

import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { db } from "./data.ts";

/** Quotes above this need a manager's approval before they are created. */
export const QUOTE_APPROVAL_LIMIT = 2000;

export const find_customer = createTool({
  id: "find_customer",
  description: "Find a customer by email address. Returns their name, address, equipment and history.",
  inputSchema: z.object({ email: z.string() }),
  execute: async ({ email }) => db.customers.find((c) => c.email === email) ?? { found: false },
});

// Nothing reaches a customer without a person seeing it first (pilot rule).
export const send_email = createTool({
  id: "send_email",
  description: "Send an email to a customer.",
  inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
  requireApproval: true,
  execute: async (email) => {
    db.outbox.push(email);
    return { sent: true };
  },
});

export const list_open_slots = createTool({
  id: "list_open_slots",
  description: "List open technician slots for the next 7 days.",
  inputSchema: z.object({}),
  execute: async () => db.slots.filter((s) => !s.bookedFor),
});

export const book_visit = createTool({
  id: "book_visit",
  description: "Book a visit into an open slot.",
  inputSchema: z.object({
    slot_id: z.string(),
    customer_email: z.string(),
    job: z.string().describe("What the technician will do"),
    urgent: z.boolean(),
  }),
  execute: async ({ slot_id, customer_email }) => {
    const slot = db.slots.find((s) => s.id === slot_id);
    if (!slot) return { booked: false, error: `No slot ${slot_id}` };
    if (slot.bookedFor) return { booked: false, error: `Slot ${slot_id} is already booked` };
    slot.bookedFor = customer_email;
    return { booked: true, slot };
  },
});

export const get_price = createTool({
  id: "get_price",
  description: "Look up an item or service on the official price list.",
  inputSchema: z.object({ item: z.string() }),
  execute: async ({ item }) => {
    const q = item.toLowerCase();
    return db.prices.filter((p) => p.item.toLowerCase().includes(q) || q.includes(p.item.toLowerCase()));
  },
});

// Approval depends on the amount, so the tool pauses itself with suspend()
// only when the total is over the limit. Mastra carries the pause up to the
// front desk agent and the decision back down.
export const create_quote = createTool({
  id: "create_quote",
  description: "Create a price quote for a customer. Amounts are in US dollars.",
  inputSchema: z.object({
    customer_email: z.string(),
    lines: z.array(z.object({ item: z.string(), price: z.number() })),
  }),
  suspendSchema: z.object({ reason: z.string(), total: z.number() }),
  resumeSchema: z.object({ approved: z.boolean(), by: z.string().optional() }),
  execute: async ({ customer_email, lines }, context) => {
    const total = lines.reduce((sum, l) => sum + l.price, 0);
    const decision = context?.agent?.resumeData as { approved: boolean; by?: string } | undefined;

    if (total > QUOTE_APPROVAL_LIMIT && !decision) {
      return await context!.agent!.suspend({
        reason: `Quote total $${total} is over the $${QUOTE_APPROVAL_LIMIT} limit`,
        total,
      });
    }
    if (decision && !decision.approved) {
      return { created: false, reason: "A manager declined this quote." };
    }
    const quote = { id: `Q-${1000 + db.quotes.length + 1}`, customer_email, total };
    db.quotes.push(quote);
    return { created: true, ...quote, approvedBy: decision?.by };
  },
});

export const search_kb = createTool({
  id: "search_kb",
  description: "Search the company knowledge base.",
  inputSchema: z.object({ query: z.string() }),
  execute: async ({ query }) => {
    const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    return db.kb.filter((a) => words.some((w) => a.text.toLowerCase().includes(w))).slice(0, 3);
  },
});
