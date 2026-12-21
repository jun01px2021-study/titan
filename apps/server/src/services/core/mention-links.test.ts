// Rendering @mentions (#770): a mention links to the player under the name
// they have now; unknown handles stay as typed.
import { describe, expect, test } from "bun:test";
import { mentionToken } from "@hype/contracts/mentions";
import { mongoose } from "@hype/db";

import {
	linkMentions,
	type MentionDirectory,
	type MentionTarget,
	mentionAttributes,
	mentionedUserIds,
} from "./mention-links";

const SID = "76561198000000101";
const target: MentionTarget = {
	name: "New [Name]",
	steamId: SID,
	userId: new mongoose.Types.ObjectId(),
};
const directory: MentionDirectory = {
	accounts: new Map([[SID, target]]),
	handles: new Map([
		["pal", target],
		[SID, target],
	]),
};
const link = `[@New \\[Name\\]](/u/${SID} "mention")`;

const forumHref = (id: string) => `/profiles/${id}`;
const mark = (href: string) => ({ href, title: "mention" });

describe("linkMentions", () => {
	test("a picked player shows the name they have now", () => {
		const text = `gg ${mentionToken("Old", SID)}!`;
		expect(linkMentions(text, directory)).toBe(`gg ${link}!`);
	});

	test("typed handles link too, in any case", () => {
		const out = linkMentions("hi @PAL and @pal", directory);
		expect(out).toBe(`hi ${link} and ${link}`);
	});

	test("an unknown handle stays; an unknown pick keeps its written name", () => {
		const other = "76561198000000202";
		const text = `@nobody ${mentionToken("Gone", other)}`;
		const out = linkMentions(text, directory);
		expect(out).toBe(`@nobody [@Gone](/u/${other} "mention")`);
	});

	test("code and e-mail addresses stay; the forum links its own way", () => {
		const text = "`@pal` mail a@pal.io";
		expect(linkMentions(text, directory)).toBe(text);
		const forum = linkMentions("@pal", directory, forumHref);
		expect(forum).toBe(`[@New \\[Name\\]](/profiles/${SID} "mention")`);
	});
});

describe("mentionAttributes", () => {
	test("a mention link to a profile gets the mention class", () => {
		for (const href of [`/u/${SID}`, `/profiles/${SID}`]) {
			expect(mentionAttributes(mark(href))).toEqual({ class: "mention", href });
		}
	});

	test("other links keep their title or lose only the marker", () => {
		const shop = { href: "/shop", title: "Shop" };
		expect(mentionAttributes(shop)).toEqual(shop);
		const away = "https://x.test";
		expect(mentionAttributes(mark(away))).toEqual({ href: away });
	});
});

describe("mention pills (#1046)", () => {
	const avatar = "https://avatars.steamstatic.com/abc123_full.jpg";
	const plus: MentionTarget = { ...target, avatar, nameColor: "FF8800" };
	const withPlus: MentionDirectory = {
		accounts: new Map([[SID, plus]]),
		handles: new Map([[SID, plus]]),
	};

	test("the link carries the player's picture and Titan+ colour", () => {
		const out = linkMentions(mentionToken("x", SID), withPlus);
		expect(out).toBe(`[@New \\[Name\\]](/u/${SID} "mention|${avatar}|ff8800")`);
	});

	test("the sanitizer turns them into data attributes", () => {
		const title = `mention|${avatar}|ff8800`;
		expect(mentionAttributes({ href: `/u/${SID}`, title })).toEqual({
			class: "mention",
			"data-avatar": avatar,
			"data-color": "ff8800",
			href: `/u/${SID}`,
		});
	});

	test("anything else in the title is dropped", () => {
		const title = 'mention|javascript:alert(1)|"red"';
		expect(mentionAttributes({ href: `/u/${SID}`, title })).toEqual({
			class: "mention",
			href: `/u/${SID}`,
		});
		const bad: MentionTarget = {
			...target,
			avatar: 'https://x/"a',
			nameColor: "red",
		};
		const directoryBad: MentionDirectory = {
			accounts: new Map([[SID, bad]]),
			handles: new Map(),
		};
		expect(linkMentions(mentionToken("x", SID), directoryBad)).toBe(link);
	});
});

describe("mentionedUserIds", () => {
	test("each player once, however often they are named", async () => {
		const text = `@pal ${mentionToken("x", SID)} @${SID} @nobody`;
		const ids = await mentionedUserIds(text, directory);
		expect(ids.map(String)).toEqual([String(target.userId)]);
	});
});
