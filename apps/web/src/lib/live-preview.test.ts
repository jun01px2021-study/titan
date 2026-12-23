import { describe, expect, test } from "bun:test";

import { wantsPreview } from "@/lib/live-preview";

describe("wantsPreview", () => {
	test("what the editor draws itself needs no preview", () => {
		for (const text of [
			"",
			"gg everyone, see you tomorrow",
			"my_steam_name joined at 10:30",
			"this is **big** and _good_ and `code`",
			"[site](https://titan.tf)",
			"![pic](https://x.y/a.png)",
			"# Patch notes\n\n- one\n- two",
			"> quoted",
			"thanks @myst, see https://titan.tf",
		]) {
			expect(wantsPreview(text)).toBe(false);
		}
	});

	test("tags, embeds and emotes ask for a preview", () => {
		for (const text of [
			"[color: red]hi[/color]",
			"[center]middle[/center]",
			"[spoiler]twist[/spoiler]",
			"[video]https://youtu.be/abc[/video]",
			"!thread 123",
			"!item 42",
			"nice :kappa:",
			"join #[Giveaway](/arcade/giveaways/12)",
			"#[Contract](/contracts/campaign?set=0123456789abcdef01234567)",
			"look: https://titan.tf/arcade/giveaways/12",
		]) {
			expect(wantsPreview(text)).toBe(true);
		}
	});
});
