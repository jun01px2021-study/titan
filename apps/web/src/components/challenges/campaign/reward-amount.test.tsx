import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import type { RewardView } from "../types";
import { RewardAmount } from "./reward-amount";

const reward = (over: Partial<RewardView>): RewardView => ({
	description: "",
	image: "",
	itemId: "1",
	label: "",
	legacyItemId: null,
	name: "",
	quality: "",
	quantity: 1,
	type: "Display",
	...over,
});
const html = (over: Partial<RewardView>) =>
	renderToStaticMarkup(<RewardAmount reward={reward(over)} />);

describe("a campaign reward's words (titantf/titan#1114)", () => {
	test("credits are dollars beside their icon", () => {
		const out = html({
			label: "250 Credits",
			legacyItemId: 2301,
			name: "Credits",
			quantity: 250,
		});
		expect(out).toContain('title="$250.00 credits"');
		expect(out).toContain('<span aria-hidden="true">$250</span>');
	});

	test("gems are their icon and number", () => {
		const out = html({ label: "1,000 Gems", legacyItemId: 2303 });
		expect(out).toContain('<span aria-hidden="true">1,000</span>');
	});

	test("an item keeps its name", () => {
		expect(html({ label: "2 Unique Key", type: "Tool" })).toBe("2 Key");
	});
});
