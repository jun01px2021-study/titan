// The private messages docs page quotes the limits (#249): each number on it
// is compared with the constant the server enforces (docs/CONVENTIONS.md
// "Runtime testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	PLAYER_SETTINGS,
	type PlayerSetting,
} from "@hype/contracts/player-settings";
import {
	NEW_CONVERSATIONS_PER_HOUR,
	PRIVATE_MESSAGE_MAX,
	PRIVATE_MESSAGE_REPORT_CONTEXT,
	PRIVATE_MESSAGES_PER_MINUTE,
} from "@hype/contracts/private-messages";

const page = readFileSync(
	join(
		import.meta.dir,
		"../../fumadocs/content/docs/community/private-messages.mdx"
	),
	"utf8"
).replaceAll("\r\n", "\n");

describe("private messages docs quote the rules", () => {
	test("the length of a message", () => {
		expect(page).toContain(
			`up to **${PRIVATE_MESSAGE_MAX.toLocaleString("en-US")} characters**`
		);
	});

	test("how many messages and new conversations", () => {
		expect(page).toContain(
			`**${PRIVATE_MESSAGES_PER_MINUTE} messages a minute**`
		);
		expect(page).toContain(
			`**${NEW_CONVERSATIONS_PER_HOUR} new conversations an hour**`
		);
	});

	test("the setting, its choices and where it starts", () => {
		const list: readonly PlayerSetting[] = PLAYER_SETTINGS;
		const setting = list.find(({ key }) => key === "privateMessages");
		expect(setting?.default).toBe("everyone");
		// The name is broken over two lines in the page.
		expect(page.replaceAll("\n", " ")).toContain(`**${setting?.label}**`);
		const options = setting?.type === "choice" ? setting.options : [];
		expect(options).toHaveLength(3);
		for (const { label } of options) {
			expect(page).toContain(`| **${label}** |`);
		}
	});

	test("read ticks, on until the player turns them off", () => {
		const list: readonly PlayerSetting[] = PLAYER_SETTINGS;
		const setting = list.find(({ key }) => key === "readTicks");
		expect(setting?.default).toBe(true);
		expect(page).toContain(`with **${setting?.label}** in`);
		expect(page).toContain("It is on until you do.");
	});

	test("private messages in game, on until the player turns them off", () => {
		const list: readonly PlayerSetting[] = PLAYER_SETTINGS;
		const setting = list.find(({ key }) => key === "privateMessagesInGame");
		expect(setting?.default).toBe(true);
		expect(page).toContain(`**${setting?.label}**`);
		expect(page).toContain("`!dm <player> <message>`");
	});

	test("what staff see around a reported message", () => {
		expect(page).toContain(
			`up to **${PRIVATE_MESSAGE_REPORT_CONTEXT} messages** before and after`
		);
	});
});
