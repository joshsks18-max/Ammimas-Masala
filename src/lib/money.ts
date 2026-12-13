const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Format integer paise as ₹ with Indian digit grouping. */
export function formatINR(paise: number): string {
  return fmt.format(paise / 100);
}

/** GST contained in a GST-inclusive amount, rounded to the nearest paisa. */
export function includedTax(grossPaise: number, rateBps: number): number {
  return Math.round((grossPaise * rateBps) / (10000 + rateBps));
}
