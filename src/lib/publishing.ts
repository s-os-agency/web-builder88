/** Only offers with a real fulfillment path may appear in the gallery. */
export function isTemplateAvailable(priceLabel: string, priceFils?: number | null): boolean {
  // Free remixes, or premium templates sold through Ziina checkout.
  return priceLabel.trim().toLowerCase() === "free" || (typeof priceFils === "number" && priceFils > 0);
}

export function formatPrice(priceFils: number, currency: string): string {
  return `${currency} ${(priceFils / 100).toFixed(priceFils % 100 === 0 ? 0 : 2)}`;
}
