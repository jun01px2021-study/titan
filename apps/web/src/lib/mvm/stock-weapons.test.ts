import { expect, test } from "bun:test";

import { stockFirst } from "./stock-weapons";

test("the stock weapons come first and the rest keep their order", () => {
	const items = ["The Air Strike", "TF_WEAPON_SHOVEL", "Black Box"].map(
		(written) => ({ written })
	);
	expect(stockFirst(items).map(({ written }) => written)).toEqual([
		"TF_WEAPON_SHOVEL",
		"The Air Strike",
		"Black Box",
	]);
});
