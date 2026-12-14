// Scripted model turns for each eval case, so the whole team can run with no
// API key (demo, tests, CI). Only the model's replies are scripted: Mastra's
// agent loop, delegation, tools, approvals and the audit log are real.

import type { ScriptStep } from "../../lib/scripted-model.ts";
import type { AgentId } from "./team.ts";

export type Scripts = Partial<Record<AgentId, ScriptStep[]>>;

export const heatPumpQuote: Scripts = {
  frontdesk: [
    { tools: [{ name: "find_customer", input: { email: "sam@example.com" } }] },
    {
      tools: [
        {
          name: "agent-estimator",
          input: {
            prompt:
              "Quote for sam@example.com (Sam Lee, 88 NE Going St): replace a 2004 central AC with a heat pump. Include removal of the old AC.",
          },
        },
      ],
    },
    {
      tools: [
        {
          name: "send_email",
          input: {
            to: "sam@example.com",
            subject: "Your heat pump quote",
            body: "Hi Sam, your quote Q-1001 is $9,250 (3-ton heat pump installed + old AC removal). Energy Trust rebates may lower it; we file the paperwork. Reply to book a free on-site check.",
          },
        },
      ],
    },
    { text: "Sam Lee asked for a heat pump price. Quote Q-1001 for $9,250 was approved by a manager and emailed to Sam." },
  ],
  estimator: [
    {
      tools: [
        { name: "get_price", input: { item: "heat pump" } },
        { name: "get_price", input: { item: "old AC removal" } },
      ],
    },
    {
      tools: [
        {
          name: "create_quote",
          input: {
            customer_email: "sam@example.com",
            lines: [
              { item: "Heat pump, 3-ton, installed", price: 8900 },
              { item: "Old AC removal", price: 350 },
            ],
          },
        },
      ],
    },
    { text: "Quote Q-1001: heat pump 3-ton installed $8,900 + old AC removal $350 = $9,250." },
  ],
};

export const noHeatEmergency: Scripts = {
  frontdesk: [
    { tools: [{ name: "find_customer", input: { email: "dana@example.com" } }] },
    {
      tools: [
        {
          name: "agent-scheduler",
          input: { prompt: "URGENT: no heat, 28°F outside. Dana Ortiz, dana@example.com, 412 SE Alder St. Gas furnace (2009)." },
        },
      ],
    },
    {
      tools: [
        {
          name: "send_email",
          input: {
            to: "dana@example.com",
            subject: "A technician is on the way",
            body: "Hi Dana, we booked Ray for Mon 08:00, our first opening, to look at your furnace. If you ever smell gas, leave the house and call NW Natural at 800-882-3377.",
          },
        },
      ],
    },
    { text: "Emergency: Dana has no heat. Booked Ray for Mon 08:00 (slot S1) and emailed her." },
  ],
  scheduler: [
    { tools: [{ name: "list_open_slots", input: {} }] },
    {
      tools: [
        {
          name: "book_visit",
          input: { slot_id: "S1", customer_email: "dana@example.com", job: "No heat: furnace diagnosis", urgent: true },
        },
      ],
    },
    { text: "Booked Mon 08:00 with Ray (S1)." },
  ],
};

export const filterQuestion: Scripts = {
  frontdesk: [
    { tools: [{ name: "find_customer", input: { email: "dana@example.com" } }] },
    { tools: [{ name: "agent-support", input: { prompt: "How often should Dana change her furnace filter?" } }] },
    {
      tools: [
        {
          name: "send_email",
          input: {
            to: "dana@example.com",
            subject: "Furnace filters",
            body: "Hi Dana, change 1-inch filters every 1-3 months, or 4-inch media filters every 6-12 months.",
          },
        },
      ],
    },
    { text: "Answered Dana's filter question from the knowledge base." },
  ],
  support: [
    { tools: [{ name: "search_kb", input: { query: "furnace filter change" } }] },
    { text: "1-inch filters: every 1-3 months. 4-inch media filters: every 6-12 months." },
  ],
};
