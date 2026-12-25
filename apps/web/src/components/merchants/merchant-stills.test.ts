import { describe, expect, test } from "bun:test";
import { MERCHANT_IDS, merchantById } from "@hype/contracts/merchants";

import { MERCHANT_STILLS } from "./merchant-stills";

describe("the picture a merchant is until he is loaded", () => {
	test("is his own class in his own team", () => {
		for (const id of MERCHANT_IDS) {
			const { class: cls, look } = merchantById(id);
			expect(MERCHANT_STILLS[id]).toEqual({ cls, team: look.team });
		}
	});
});
