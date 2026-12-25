/** Only free remixes have a working fulfillment path until Neon checkout is implemented. */
export function isTemplateAvailable(priceLabel: string, priceFils?: number | null): boolean {
  void priceFils;
  return priceLabel.trim().toLowerCase() === "free";
}

export function formatPrice(priceFils: number, currency: string): string {
  return `${currency} ${(priceFils / 100).toFixed(priceFils % 100 === 0 ? 0 : 2)}`;
}
