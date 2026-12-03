/** Only offers with a real fulfillment path may appear in the gallery. */
export function isTemplateAvailable(priceLabel: string): boolean {
  // Build88 currently fulfills free remixes only; no payment checkout exists.
  return priceLabel.trim().toLowerCase() === "free";
}