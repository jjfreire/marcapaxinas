import { describe, expect, it } from "vitest";

import { cloths } from "@/db/schema";
import { pickCloth } from "@/lib/cloth";

describe("pickCloth", () => {
  it("never repeats a neighbour's cloth, and always picks the same for a book", () => {
    const ids = Array.from({ length: 50 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    for (const id of ids) {
      const neighbours = [cloths[0], cloths[1], cloths[2]];
      const cloth = pickCloth(id, neighbours);
      expect(neighbours).not.toContain(cloth);
      expect(pickCloth(id, neighbours)).toBe(cloth);
    }
  });
});
