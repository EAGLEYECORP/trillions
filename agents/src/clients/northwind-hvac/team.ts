// Example client: a heating and air-conditioning company. A front desk agent
// reads every customer message and leads three specialist subagents.

import { Agent } from "@mastra/core/agent";
import type { Model } from "../../lib/scripted-model.ts";
import type { AuditLog } from "../../lib/audit.ts";
import { clientBrief } from "../../lib/brief.ts";
import * as t from "./tools.ts";

export const brief = clientBrief({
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
});

export type AgentId = "frontdesk" | "scheduler" | "estimator" | "support";

/** Default live model. Needs ANTHROPIC_API_KEY. */
export const LIVE_MODEL = "anthropic/claude-opus-5-5";

/**
 * Build the team. `model` swaps in other models (tests use scripted ones);
 * `audit` records every tool call each agent makes.
 */
export function createTeam(opts: { model?: (id: AgentId) => Model; audit?: AuditLog } = {}) {
  const model = opts.model ?? (() => LIVE_MODEL);
  const hooks = (id: AgentId) => opts.audit?.hooksFor(id);

  const scheduler = new Agent({
    id: "scheduler",
    name: "Scheduler",
    description: "Books service visits into the technicians' calendar. Tell it the customer, the job, and whether it is URGENT.",
    instructions: brief(`
You book service visits. Check open slots, pick the earliest slot that suits the customer
(URGENT jobs take the first slot of any kind), and book it. Report the booked time and technician.`),
    model: model("scheduler"),
    hooks: hooks("scheduler"),
    tools: { list_open_slots: t.list_open_slots, book_visit: t.book_visit },
  });

  const estimator = new Agent({
    id: "estimator",
    name: "Estimator",
    description: "Prepares price quotes from the official price list. Tell it the customer and what they want done.",
    instructions: brief(`
You prepare quotes. Look up every item on the price list, add them up, and create the quote.
Report the quote id, line items and total.`),
    model: model("estimator"),
    hooks: hooks("estimator"),
    tools: { get_price: t.get_price, create_quote: t.create_quote },
  });

  const support = new Agent({
    id: "support",
    name: "Support",
    description: "Answers customer questions from the company knowledge base.",
    instructions: brief("You answer questions. Search the knowledge base and answer only from what it says."),
    model: model("support"),
    hooks: hooks("support"),
    tools: { search_kb: t.search_kb },
  });

  const frontdesk = new Agent({
    id: "frontdesk",
    name: "Front desk",
    description: "Reads every incoming customer message, finds the customer, and routes the work.",
    instructions: brief(`
You lead the team. Look up the customer first. Decide what they need: booking a visit, a price
quote, or an answer to a question. Hand booking to the scheduler, prices to the estimator, and
questions to support. For an emergency, hand it to the scheduler marked URGENT. Finally, send the
customer one email that sums up what happens next.`),
    model: model("frontdesk"),
    hooks: hooks("frontdesk"),
    tools: { find_customer: t.find_customer, send_email: t.send_email },
    agents: { scheduler, estimator, support },
    defaultOptions: { maxSteps: 10 },
  });

  return { frontdesk, scheduler, estimator, support };
}
