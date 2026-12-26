/// <reference types="bun" />
import { expect, test } from "bun:test";

import { placeOf } from "./servers";

test("a server shows the place of its machine, not its region", () => {
	expect(placeOf({ countryId: "hk", region: "Asia" })).toBe("HK");
	expect(placeOf({ countryId: "VA", region: "US East" })).toBe("VA");
	expect(placeOf({ countryId: " de ", region: "EU" })).toBe("DE");
});

test("without a place code it shows the region", () => {
	expect(placeOf({ countryId: "", region: "EU" })).toBe("EU");
	expect(placeOf({ countryId: "127", region: "EU" })).toBe("EU");
});
