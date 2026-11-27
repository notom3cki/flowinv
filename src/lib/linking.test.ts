import { describe, expect, it } from "vitest";
import { decideLink } from "./linking";

const cards = [{ id: "c1", name: "Chicken Fillet Fresh", base_unit: "kg" }];

describe("shared product cards", () => {
  it("links automatically when the name is the same", () => {
    expect(decideLink("chicken fillet, fresh", "kg", cards, new Set())).toEqual({ type: "link", productId: "c1" });
  });
  it("asks the user when unsure", () => {
    expect(decideLink("Chicken Fillet Fresh 5kg", "kg", cards, new Set()).type).toBe("ask");
  });
  it("remembers a 'not the same' decision and does not ask again", () => {
    expect(decideLink("Chicken Fillet Fresh 5kg", "kg", cards, new Set(["c1"])).type).toBe("new");
  });
});
