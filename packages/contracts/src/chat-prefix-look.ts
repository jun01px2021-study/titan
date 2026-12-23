// The prefix before a name in game chat, as coloured runs: titan-chat's
// Format_Prefix, Format_LevelTier and Format_PaintPrefix (format.sp). The game
// draws the lines typed in game itself; this is for the lines it does not: the
// website's previews (apps/web components/tf2-scene/screen/lines.ts) and the
// website's own chat lines in game (titantf/titan#1723, services/chat/
// sender-look.ts). Change both sides together.
import { fullNumber } from "./number-format";
import { rebirthMark } from "./rebirth";

/** Some text in one colour (#RRGGBB). */
export interface Run {
	color: string;
	text: string;
}

/** TF2's \x01 default chat colour. */
export const CHAT_DEFAULT = "#FBECCB";
/** titan-chat C_WHITE. */
export const WHITE = "#FFFFFF";
/** The Titan+ heart. */
export const PLUS_PINK = "#EF4293";

const HEX6 = /^#?([0-9a-f]{6})$/i;

/** "#RRGGBB" for a saved colour ("ff8800" or "#ff8800"), else null. */
export function hexOf(value: string | null | undefined): string | null {
	const match = HEX6.exec((value ?? "").trim());
	return match ? `#${match[1]?.toUpperCase()}` : null;
}

const BAR: Run = { color: WHITE, text: "| " };

/* ------------------------------- level tier -------------------------------- */

const TIER_COLORS = [
	"#B0C3D9",
	"#5E98D9",
	"#4B69FF",
	"#8847FF",
	"#D32CE6",
	"#EB4B4B",
] as const;
const BAND_COLORS = ["#9F5538", "#AFBDC3", "#CCA917"] as const;
/** Colours of the R mark by rebirths, from 1 (titan/level.inc). */
const REBIRTH_COLORS = ["#4B69FF", "#8847FF", "#D32CE6", "#EB4B4B"] as const;

/** Colour of the R mark of a player with `count` rebirths. */
export const rebirthColor = (count: number): string =>
	count >= 10 ? "#FF8C1A" : (REBIRTH_COLORS[count - 1] ?? "#E4AE39");

/** "Lvl 12 ★", or "Lvl R3 · 12 ★" with the R mark in its own colour. */
function levelRuns(
	color: string,
	rebirths: number,
	level: number,
	stars = ""
): Run[] {
	const mark = rebirthMark(rebirths);
	if (!mark) {
		return [{ color, text: `Lvl ${level} ${stars}` }];
	}
	return [
		{ color, text: "Lvl " },
		{ color: rebirthColor(rebirths), text: mark },
		{ color, text: ` · ${level} ${stars}` },
	];
}

/** Format_LevelTier: the "Lvl 12 ★ | " chat prefix for `level`. */
export function levelTierRuns(input: number, rebirths = 0): Run[] {
	const level = Math.max(1, Math.trunc(input));
	if (level <= 1200) {
		const tier = Math.trunc((level - 1) / 150);
		const shown = level - tier * 150;
		const color = TIER_COLORS[Math.trunc((shown - 1) / 25)] ?? WHITE;
		return [...levelRuns(color, rebirths, shown, "★".repeat(tier)), BAR];
	}
	if (level <= 2700) {
		const band = Math.trunc((level - 1201) / 500);
		const base = 1200 + band * 500;
		const count = Math.trunc((level - base - 1) / 100) + 1;
		const shown = level - (base + (count - 1) * 100);
		const color = BAND_COLORS[band] ?? WHITE;
		return [...levelRuns(color, rebirths, shown, "★".repeat(count)), BAR];
	}
	if (level <= 3200) {
		const count = Math.trunc((level - 2701) / 100) + 1;
		const shown = level - (2700 + (count - 1) * 100);
		return [
			...levelRuns("#30405F", rebirths, shown),
			{ color: "#CCA917", text: "★".repeat(count) },
			BAR,
		];
	}
	const count = level > 3600 ? 5 : Math.trunc((level - 3201) / 100) + 1;
	const shown =
		level > 3600 ? level - 3600 : level - (3200 + (count - 1) * 100);
	const stars: Run[] = Array.from({ length: count }, (_, i) => ({
		color: i % 2 === 0 ? "#BBD3FF" : "#D5C68C",
		text: "★",
	}));
	return [...levelRuns("#343846", rebirths, shown), ...stars, BAR];
}

/* ------------------------------- every choice ------------------------------ */

/** Career numbers a prefix can show. */
export interface PrefixStats {
	assists: number;
	deaths: number;
	/** Whole dollars of the wallet. */
	dollars: number;
	gems: number;
	kills: number;
	robotAssists: number;
	robotDeaths: number;
	robotKills: number;
	roundsWon: number;
	/** Lifetime XP. */
	xp: number;
}

/** What only the player's live data can tell a prefix. */
export interface PrefixFacts {
	contributor: boolean;
	country: {
		/** "DE", "" when unknown. */
		code2: string;
		/** "DEU", "" when unknown. */
		code3: string;
		name: string;
	};
	/** May this player show the role tag of this choice (21 to 25)? */
	mayShow: (prefix: number) => boolean;
	/** The earned text of the choice (season, rebirth, guild), "" without one. */
	own: Run;
	rank: { global: number; national: number };
	/** Short numbers ("1.2K"), the `shortChatPrefix` setting. */
	short: boolean;
	/** The name already wears the staff star. */
	staffIcon: boolean;
	stats: PrefixStats;
	twitch: boolean;
	youtube: boolean;
}

export interface PrefixPlayer {
	/** Left out by a preview, which then cannot draw every choice. */
	facts?: PrefixFacts;
	level: number;
	plus: boolean;
	rebirths?: number;
}

const THOUSAND = { size: 1e3, unit: "K" };
const UNITS = [{ size: 1e9, unit: "B" }, { size: 1e6, unit: "M" }, THOUSAND];

/** Titan_FormatBigNumber: "999", "1.2K", "3M". */
function shortNumber(value: number): string {
	if (value < 1000) {
		return fullNumber(value);
	}
	const { size, unit } = UNITS.find((row) => value >= row.size) ?? THOUSAND;
	return `${(value / size).toFixed(1).replace(".0", "")}${unit}`;
}

/** Text without a colour of its own shows in the chat's default colour. */
const plain = (text: string): Run[] => [
	{ color: CHAT_DEFAULT, text: `${text} | ` },
];

/** Format_Special: the tag when eligible, else "I ♥ <fan> | ". */
const special = (eligible: boolean, tag: Run[], fan: string): Run[] =>
	eligible
		? [...tag, { color: WHITE, text: " | " }]
		: [
				{ color: CHAT_DEFAULT, text: "I " },
				{ color: PLUS_PINK, text: "♥ " },
				{ color: WHITE, text: `${fan} | ` },
			];

/** titan-chat CHAT_PLUS_TAG. */
const PLUS_TAG: Run[] = [
	{ color: "#FF8AC6", text: "T" },
	{ color: "#F971B8", text: "i" },
	{ color: "#F45AAA", text: "t" },
	{ color: "#EF4293", text: "a" },
	{ color: "#E33383", text: "n" },
	{ color: "#D6246F", text: "+" },
];

/** Format_Kdr as "1.5". */
const ratio = (kills: number, deaths: number): string =>
	(kills > 0 && deaths > 0 ? kills / deaths : kills).toFixed(1);

type Draw = (facts: PrefixFacts, player: PrefixPlayer) => Run[];

const stat =
	(key: keyof PrefixStats, before: string, after: string): Draw =>
	({ short, stats }) => {
		const value = (short ? shortNumber : fullNumber)(stats[key]);
		return plain(`${before}${value}${after}`);
	};

/**
 * A staff role shows by the star before the name, never by a tag as well; Mod
 * and Admin show nothing at all for those who are, so that undercover staff do
 * not give themselves away (Format_RoleShownByIcon).
 */
const role =
	(prefix: number, color: string | null, tag: string, fan: string): Draw =>
	({ mayShow, staffIcon }) => {
		const allowed = mayShow(prefix);
		if (allowed && (staffIcon || color === null)) {
			return [];
		}
		return special(allowed, [{ color: color ?? WHITE, text: tag }], fan);
	};

const own: Draw = (facts, { level, rebirths }) =>
	facts.own.text
		? [{ color: facts.own.color, text: `${facts.own.text} ` }, BAR]
		: levelTierRuns(level, rebirths);

/** The choices that need live data, by their number in CHAT_PREFIXES. */
const DRAWS: Readonly<Record<number, Draw>> = {
	3: stat("xp", "", " XP"),
	4: ({ rank }) => plain(`#${fullNumber(rank.global)}`),
	5: ({ country, rank }) =>
		plain(`#${fullNumber(rank.national)} ${country.name}`),
	6: stat("dollars", "$", ""),
	7: stat("gems", "", " Gems"),
	8: stat("kills", "", " Kills"),
	9: stat("assists", "", " Assists"),
	10: stat("deaths", "", " Deaths"),
	11: stat("roundsWon", "", " Rounds Won"),
	12: ({ stats }) => plain(`${ratio(stats.kills, stats.deaths)} KDR`),
	13: stat("robotKills", "", " Robot Kills"),
	14: stat("robotAssists", "", " Robot Assists"),
	15: stat("robotDeaths", "", " Robot Deaths"),
	16: ({ stats }) =>
		plain(`${ratio(stats.robotKills, stats.robotDeaths)} Robot KDR`),
	17: ({ country }) => plain(country.code2 || "??"),
	18: ({ country }) => plain(country.code3 || "???"),
	19: ({ youtube }) =>
		special(youtube, [{ color: "#FF0000", text: "YouTuber" }], "YouTube"),
	20: ({ twitch }) =>
		special(twitch, [{ color: "#9147FF", text: "Twitch Streamer" }], "Twitch"),
	22: role(22, "#CF7336", "Staff", "Staff"),
	23: role(23, null, "Mod", "Mods"),
	24: role(24, null, "Admin", "Admins"),
	25: role(25, "#4BDEFF", "Developer", "Developers"),
	26: ({ contributor }) =>
		special(
			contributor,
			[{ color: "#0D9488", text: "Contributor" }],
			"Contributors"
		),
	27: own,
	28: own,
	29: own,
	30: own,
	31: own,
};

/**
 * Format_Prefix for a choice of CHAT_PREFIXES. Null when it cannot be told:
 * Random (pick one first), or live data that the caller does not have.
 */
export function prefixRuns(prefix: number, player: PrefixPlayer): Run[] | null {
	const { facts, level, plus, rebirths = 0 } = player;
	switch (prefix) {
		case -1:
			return [];
		case 1:
			return levelTierRuns(level, rebirths);
		case 2: {
			const number = (facts?.short ? shortNumber : fullNumber)(level);
			const mark = rebirthMark(rebirths);
			return plain(`Lvl ${mark ? `${mark} · ` : ""}${number}`);
		}
		case 21:
			return special(plus, PLUS_TAG, "Titan+");
		default:
			return facts ? (DRAWS[prefix]?.(facts, player) ?? null) : null;
	}
}

/**
 * Format_PaintPrefix: a prefix in the Titan+ prefix colour loses its own
 * colours. The special tags (19 YouTuber to 26 Contributor) keep theirs.
 */
export function paintPrefix(
	prefix: number,
	runs: readonly Run[],
	color: string | null
): Run[] {
	return color && !(prefix >= 19 && prefix <= 26)
		? runs.map(({ text }) => ({ color, text }))
		: [...runs];
}
