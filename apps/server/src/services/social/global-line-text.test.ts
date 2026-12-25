// The sentence and the colours of an all-server chat line (#1714): each player
// in their own chat style, each item in its rarity colour, and a line that
// always fits.
import { describe, expect, test } from "bun:test";

import type { MentionLook } from "../chat/mention-draw";
import { globalLineText } from "./global-line-text";
import { lineWords } from "./global-line-words";

const ANA = "76561198000000001";
const BO = "76561198000000002";
const WHITE = "{#FFFFFF}";
const LEGENDARY = "{#DB9E1C}";
const TAGS_RE = /\{#[0-9A-F]+\}/gu;
const MORE_RE = / and \d more$/u;
const NBSP_RE = /\u00A0/gu;

const styled = (extra: Partial<MentionLook> = {}): MentionLook => ({
	color: "ff66aa",
	icons: [{ color: "FFD700", glyph: "★" }],
	name: "Ana",
	tags: { front: { color: "FF0000", gradient: "", text: "Sir" } },
	title: null,
	...extra,
});

function write(
	kind: string,
	payload: unknown,
	looks: Record<string, MentionLook> = {},
	name = "Ana"
) {
	const words = lineWords({ kind, payload }, { name, steamId: ANA });
	if (!words) {
		throw new Error(`no words for ${kind}`);
	}
	return globalLineText(words, new Map(Object.entries(looks)));
}
const chat = (...args: Parameters<typeof write>) => write(...args).chat;
const plain = (...args: Parameters<typeof write>) =>
	chat(...args).replace(TAGS_RE, "");
/** Bytes in chat, with the colour byte the game puts first. */
const bytes = (line: string) =>
	1 + Buffer.byteLength(line.replace(TAGS_RE, (tag) => tag.slice(2)));

const item = (name: string, quality = "Legendary", count = 1) => ({
	...(count > 1 ? { count } : {}),
	name,
	quality,
});
const found = (items: object[], total = items.length, how = "drop") => ({
	how,
	items,
	total,
});

describe("the player and the items", () => {
	test("a styled name: icons, tag and paint of the player's own chat", () => {
		expect(
			chat("rare_drop", found([item("Team Captain")]), { [ANA]: styled() })
		).toBe(
			`{#FFD700}★\u00A0{#FF0000}Sir\u00A0{#FF66AA}Ana${WHITE} has found: ${LEGENDARY}Team Captain`
		);
	});

	test("items of two rarities keep their own colour", () => {
		const line = chat(
			"rare_drop",
			found([item("Team Captain"), item("Pan", "Rare", 2)], 6)
		);
		expect(line).toBe(
			`${WHITE}Ana${WHITE} has found: ${LEGENDARY}Team Captain${WHITE}, 2x ${line.match(TAGS_RE)?.at(-2)}Pan${WHITE} and 3 more`
		);
		expect(line).not.toContain(`${LEGENDARY}Pan`);
	});

	test("both players of a wedding wear their own style", () => {
		const wedding = {
			accepterName: "Bo",
			accepterSteamId: BO,
			proposerName: "Ana",
			proposerSteamId: ANA,
		};
		const bare = { icons: [], tags: null };
		expect(
			chat("marriage", wedding, {
				[ANA]: styled(bare),
				[BO]: styled({ ...bare, color: "00FFFF", name: "Bo" }),
			})
		).toBe(`{#FF66AA}Ana${WHITE} and {#00FFFF}Bo${WHITE} got married`);
	});
});

describe("one short sentence", () => {
	const cases: [string, unknown, string][] = [
		[
			"battlepass_done",
			{ level: 50, name: "Winter" },
			"Ana finished the Winter battle pass",
		],
		["big_purchase", { count: 1, what: "giftcard" }, "Ana bought a gift card"],
		[
			"coinflip_win",
			{ coins: 6400, number: 7, wins: 1 },
			"Ana won 6,400 Lucky Coins in a coinflip",
		],
		[
			"coinflip_win",
			{ number: 7, valueCents: 64_000, wins: 1 },
			"Ana won a $640 coinflip",
		],
		[
			"guild_founded",
			{ name: "Night Owls", tag: "OWL" },
			"Ana founded the guild [OWL] Night Owls",
		],
		[
			"jackpot_win",
			{ chance: 5, coins: 6400, round: 3, wins: 1 },
			"Ana won the jackpot of 6,400 Lucky Coins",
		],
		["legend_defeated", { legend: "Jun", winnerName: "Bo" }, "Bo defeated Jun"],
		["legend_defeated", { legend: "Jun" }, "Jun has fallen"],
		["level_up", { level: 100, rebirths: 0 }, "Ana reached level 100"],
		[
			"plus_donation",
			{ months: 3 },
			"Ana is supporting Titan with 3 months of Titan+",
		],
		["rare_drop", found([item("Pan")], 1, "unbox"), "Ana has unboxed: Pan"],
		[
			"rebirth",
			{ boost: 1.5, chests: 1, from: 4, to: 5 },
			"Ana reached Rebirth 5",
		],
		[
			"safe_unlocked",
			{ potCents: 100, safeNumber: 3, winnerName: "Bo" },
			"Bo unlocked the 3rd safe",
		],
		[
			"safe_unlocked",
			{ bonusCents: 500_000, potCents: 100, safeNumber: 3, winnerName: "Bo" },
			"Bo unlocked the 3rd safe and its $5,000 bonus",
		],
		["safe_unlocked", { safeNumber: 3 }, "The 3rd safe was unlocked"],
		[
			"season_top",
			{
				name: "Season 1",
				season: 1,
				top: [
					{ name: "Ana", rank: 1, steamId: ANA },
					{ name: "Bo", rank: 2, steamId: BO },
				],
			},
			"Season 1 has ended: #1 Ana and #2 Bo",
		],
		[
			"tournament_top",
			{
				name: "Battle of Titan.TF",
				top: [
					{ name: "Ana", rank: 1, steamId: ANA },
					{ name: "Bo", rank: 2, steamId: BO },
				],
				tournamentId: "655555555555555555555555",
			},
			"Battle of Titan.TF has ended: #1 Ana and #2 Bo",
		],
		[
			"unusual_drop",
			found([{ ...item("The Pan"), effect: "Hot" }]),
			"Ana has found: Unusual Pan",
		],
		[
			"weapon_kept",
			{ items: [{ ...item("Big Gun"), source: "giant" }], total: 1 },
			"Ana has kept: Big Gun",
		],
	];
	for (const [kind, payload, words] of cases) {
		test(`${kind}: ${words}`, () => {
			expect(plain(kind, payload)).toBe(words);
			expect(write(kind, payload).center).toBe(words);
		});
	}

	test("a kind without words has none", () => {
		expect(
			lineWords({ kind: "user", payload: {} }, { name: "Ana", steamId: ANA })
		).toBeNull();
	});
});

describe("what a line may hold", () => {
	test("a name cannot end the command, start a comment or colour the line", () => {
		const evil = 'Evil"; {#FF0000}{titanred}quit; //x';
		for (const looks of [
			{},
			{ [ANA]: styled({ name: evil, tags: null }) },
		] as Record<string, MentionLook>[]) {
			const line = chat("level_up", { level: 100 }, looks, evil);
			expect(line).not.toContain(";");
			expect(line).not.toContain('"');
			expect(line).not.toContain("//");
			expect(line).not.toContain("{#FF0000}");
			expect(line).not.toContain("{titanred}");
			expect(line).toEndWith(`${WHITE} reached level 100`);
		}
		expect(chat("level_up", { level: 100 }, {}, " ")).toContain("Someone");
	});

	test("a long gradient name with many items: the items go first", () => {
		const long = styled({
			name: "x".repeat(32),
			tags: {
				front: {
					color: "FF0000",
					gradient: "sweep 7 FF0000 0000FF",
					text: "Champion",
				},
			},
		});
		const items = Array.from({ length: 8 }, (_, i) =>
			item(`A hat with quite a long name ${i}`)
		);
		const line = chat("rare_drop", found(items), { [ANA]: long });
		expect(bytes(line)).toBeLessThanOrEqual(252);
		expect(line).toContain("★");
		expect(line.replace(TAGS_RE, "").replace(NBSP_RE, " ")).toContain(
			"Champion xxx"
		);
		expect(line).toContain("long name 0");
		expect(line).not.toContain("long name 3");
		expect(line).toMatch(MORE_RE);
	});

	test("the longest names still fit, and the command in its 512 bytes", () => {
		const name = "名".repeat(64);
		const look = styled({ name, tags: null });
		const top = [1, 2, 3].map((rank) => ({
			name,
			rank,
			steamId: `7656119800000000${rank}`,
		}));
		const line = chat(
			"season_top",
			{ name: "Season 1", season: 1, top },
			Object.fromEntries(top.map(({ steamId }) => [steamId, look]))
		);
		expect(bytes(line)).toBeLessThanOrEqual(252);
		expect(Buffer.byteLength(`sm_ga_chat ${line}`)).toBeLessThan(512);
	});
});
