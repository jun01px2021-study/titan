import { expect, test } from "bun:test";

import { isStockMap } from "./stock-maps";

test("a name counts in any case; a new version is another map", () => {
	expect(isStockMap("KOTH_Viaduct")).toBe(true);
	expect(isStockMap("koth_viaduct_b2")).toBe(false);
});
