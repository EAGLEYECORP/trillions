// Demo data standing in for the client's CRM, calendar, price list and help docs.

type Slot = { id: string; start: string; tech: string; bookedFor?: string };

function fresh() {
  return {
    customers: [
      {
        email: "dana@example.com",
        name: "Dana Ortiz",
        address: "412 SE Alder St, Portland",
        equipment: "Gas furnace (2009), central AC (2015)",
        history: ["2025-10: furnace tune-up"],
      },
      {
        email: "sam@example.com",
        name: "Sam Lee",
        address: "88 NE Going St, Portland",
        equipment: "Central AC (2004), electric baseboard heat",
        history: [],
      },
    ],
    slots: [
      { id: "S1", start: "Mon 08:00", tech: "Ray" },
      { id: "S2", start: "Mon 13:00", tech: "Ana" },
      { id: "S3", start: "Tue 09:00", tech: "Ray" },
      { id: "S4", start: "Wed 10:00", tech: "Ana" },
    ] as Slot[],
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
    quotes: [] as { id: string; customer_email: string; total: number }[],
    outbox: [] as { to: string; subject: string; body: string }[],
  };
}

export const db = fresh();

/** Reset between runs (tests, evals). */
export function resetDb(): void {
  Object.assign(db, fresh());
}
