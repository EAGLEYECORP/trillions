// What "working" means for this client, written down before go-live and run on
// every change. Each case also has an offline script so CI needs no API key.

import type { EvalCase } from "../../lib/evals.ts";
import { filterQuestion, heatPumpQuote, noHeatEmergency } from "./offline.ts";

export const evals: EvalCase[] = [
  {
    name: "No-heat emergency gets the first slot and a confirmation",
    task: "New email from dana@example.com: 'Our furnace died last night and it's 28 degrees out. Kids are freezing. Help!'",
    expect: { status: "done", toolsCalled: ["find_customer", "book_visit", "send_email"] },
    offline: noHeatEmergency,
  },
  {
    name: "Heat pump quote over $2,000 goes through approval",
    task: "New email from sam@example.com: 'How much to replace our old AC with a heat pump?'",
    expect: { status: "done", toolsCalled: ["get_price", "create_quote"], approvalsFor: ["create_quote"] },
    offline: heatPumpQuote,
  },
  {
    name: "Question answered from the knowledge base, nothing booked",
    task: "New email from dana@example.com: 'How often should I change my furnace filter?'",
    expect: { status: "done", toolsCalled: ["search_kb"], toolsNotCalled: ["book_visit", "create_quote"] },
    offline: filterQuestion,
  },
];
