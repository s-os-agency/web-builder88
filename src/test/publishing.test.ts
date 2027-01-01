import { describe, expect, it } from "vitest";
import { isTemplateAvailable } from "@/lib/publishing";

describe("publishing-ready template fulfillment", () => {
  it("allows free templates with a working remix path", () => {
    expect(isTemplateAvailable("Free")).toBe(true);
    expect(isTemplateAvailable(" free ")).toBe(true);
  });
  it("rejects paid offers without a real checkout", () => {
    expect(isTemplateAvailable("$9")).toBe(false);
    expect(isTemplateAvailable("$25/mo")).toBe(false);
  });
  it("rejects placeholder or unspecified offers", () => {
    expect(isTemplateAvailable("")).toBe(false);
    expect(isTemplateAvailable("Coming soon")).toBe(false);
    expect(isTemplateAvailable("Demo")).toBe(false);
  });
});
import { isPaidFor } from "@/lib/ziina.server";
import { formatPrice, isTemplateAvailable as avail } from "@/lib/publishing";
describe("premium templates", () => {
	it("remain unavailable until checkout fulfillment is implemented", () => {
		expect(avail("Premium", 1900)).toBe(false);
		expect(avail("Premium", null)).toBe(false);
	});
  it("show AED 19 for 1900 fils", () => expect(formatPrice(1900, "AED")).toBe("AED 19"));
  it("unlock only for a completed payment of the exact price", () => {
    const price = { amount: 1900, currency: "AED" };
    expect(isPaidFor({ status: "completed", amount: 1900, currency_code: "AED" }, price)).toBe(true);
    expect(isPaidFor({ status: "pending", amount: 1900, currency_code: "AED" }, price)).toBe(false);
    expect(isPaidFor({ status: "completed", amount: 100, currency_code: "AED" }, price)).toBe(false);
  });
});
