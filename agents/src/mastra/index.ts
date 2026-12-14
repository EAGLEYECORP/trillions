// Entry point for Mastra's own tooling (`npm run dev` opens Mastra Studio,
// where you can chat with each agent, watch traces and test tools). Each client
// team is registered here. Needs ANTHROPIC_API_KEY for the live model.

import { Mastra } from "@mastra/core";
import { InMemoryStore } from "@mastra/core/storage";
import { createTeam } from "../clients/northwind-hvac/index.ts";

const northwind = createTeam();

export const mastra = new Mastra({
  agents: {
    "northwind-frontdesk": northwind.frontdesk,
    "northwind-scheduler": northwind.scheduler,
    "northwind-estimator": northwind.estimator,
    "northwind-support": northwind.support,
  },
  storage: new InMemoryStore(),
});
