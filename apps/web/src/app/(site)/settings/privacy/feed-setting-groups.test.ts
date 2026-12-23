// Settings > Privacy > Activity feed: every switch is under one heading.
import { describe, expect, test } from "bun:test";
import { FEED_GROUPS } from "@hype/contracts/feed-kinds";

import { settingsIn } from "@/lib/player-settings";
import { FEED_SETTING_GROUPS, groupPatch } from "./feed-setting-groups";

const keysOf = (id: string) =>
	FEED_SETTING_GROUPS.find((group) => group.id === id)?.settings.map(
		({ key }) => key
	);

describe("the groups of the feed switches", () => {
	test("hold every switch once", () => {
		const grouped = FEED_SETTING_GROUPS.flatMap(({ settings }) =>
			settings.map(({ key }) => key)
		);
		expect([...grouped].sort()).toEqual(
			settingsIn("feed")
				.map(({ key }) => key)
				.sort()
		);
	});

	test("are the headings of the feed's filter, in its order", () => {
		const labels = FEED_SETTING_GROUPS.map(({ label }) => label);
		expect(labels).toEqual(
			FEED_GROUPS.map(({ label }) => label).filter((label) =>
				labels.some((shown) => shown === label)
			)
		);
	});

	test("one switch turns the whole group", () => {
		const together = FEED_SETTING_GROUPS.find(({ id }) => id === "together");
		expect(keysOf("together")).toEqual([
			"feedWeddings",
			"feedAnniversaries",
			"feedBirthday",
		]);
		expect(groupPatch({ settings: together?.settings ?? [] }, false)).toEqual({
			feedAnniversaries: false,
			feedBirthday: false,
			feedWeddings: false,
		});
	});
});
