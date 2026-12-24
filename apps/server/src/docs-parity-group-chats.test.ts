// The guild and group chats docs page quotes the limits (#1964): each number
// on it is compared with the constant the server enforces
// (docs/CONVENTIONS.md "Runtime testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	GROUP_CHAT_ADDS_PER_HOUR,
	GROUP_CHAT_DECLINE_DAYS,
	GROUP_CHAT_MAX_MEMBERS,
	GROUP_CHAT_NAME_MAX,
	GROUP_CHAT_NAME_MIN,
	GROUP_CHAT_READ_DAYS,
	GROUP_CHATS_PER_PLAYER,
	GROUP_MESSAGE_REPORT_CONTEXT,
	GROUP_MESSAGES_PER_MINUTE,
	NEW_GROUP_CHATS_PER_HOUR,
} from "@hype/contracts/group-chats-limits";
import { PRIVATE_MESSAGE_MAX } from "@hype/contracts/private-messages";

// Lines are broken anywhere in the page.
const page = readFileSync(
	join(
		import.meta.dir,
		"../../fumadocs/content/docs/community/group-chats.mdx"
	),
	"utf8"
).replaceAll(/\s+/g, " ");

describe("guild and group chats docs quote the rules", () => {
	test.each([
		["players in a group", `Up to **${GROUP_CHAT_MAX_MEMBERS} players**`],
		[
			"the name of a group",
			`**${GROUP_CHAT_NAME_MIN} to ${GROUP_CHAT_NAME_MAX} characters**`,
		],
		["asking again", `for **${GROUP_CHAT_DECLINE_DAYS} days**`],
		[
			"the length of a message",
			`up to **${PRIVATE_MESSAGE_MAX.toLocaleString("en-US")} characters**`,
		],
		["the time of a read", `kept for **${GROUP_CHAT_READ_DAYS} days**`],
		[
			"what staff see around a reported message",
			`up to **${GROUP_MESSAGE_REPORT_CONTEXT} messages** before and after`,
		],
		["messages", `**${GROUP_MESSAGES_PER_MINUTE} messages a minute**`],
		["new groups", `**${NEW_GROUP_CHATS_PER_HOUR} new groups an hour**`],
		["players added", `**${GROUP_CHAT_ADDS_PER_HOUR} players** added`],
		["groups per player", `You can be in **${GROUP_CHATS_PER_PLAYER} groups**`],
	])("%s", (_rule, line) => {
		expect(page).toContain(line);
	});
});
