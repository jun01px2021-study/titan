// How legend loot reads in chat, notifications and on the site (#1717):
// credits as "$1.84", also for rows stored before with the word. No database.
import { describe, expect, test } from "bun:test";

import { dropsText } from "./loot-grant";
import { currencyName, dropView } from "./loot-items";

describe("legend loot text", () => {
	test("credits are a dollar amount, gems keep their word", () => {
		expect(currencyName("credits", 184)).toBe("$1.84");
		expect(currencyName("credits", 200)).toBe("$2.00");
		expect(currencyName("gems", 45)).toBe("45 gems");
	});

	test("a row from before reads the same way", () => {
		const old = { amount: 184, kind: "credits", name: "1.84 credits" };
		expect(dropView(old).name).toBe("$1.84");
		expect(dropView(old).amount).toBe(1.84);
		expect(
			dropsText([
				old,
				{ amount: 45, kind: "gems", name: "45 gems" },
				{ amount: null, kind: "crate", name: "Rare Crate" },
			])
		).toBe("$1.84, 45 gems, Rare Crate");
	});
});
