// What the Titan plugins print, as coloured runs for the website previews.
// Each builder ports one plugin function, named beside it, so the preview
// shows the same text and colours as the game:
// - chat: titan-chat/format.sp (Format_Name, Format_Prefix, Format_LevelTier)
//   and say.sp (Say_Broadcast, Say_Divider).
// - target HUD: titan-hud/target.sp, ranks from titan-hud/globals.sp.
// - level HUD: titan-hud/level.sp (Level_Draw) and pure.sp.
// - fake item: titan-plus/fakeitem.sp.

/** Some text in one colour (#RRGGBB). */
export interface Run {
	color: string;
	text: string;
}

export type Team = "blu" | "red";

/** TF2's \x01 default chat colour. */
export const CHAT_DEFAULT = "#FBECCB";
/** titan-chat C_WHITE. */
export const WHITE = "#FFFFFF";
/** titan-chat C_TEAM_RED and C_TEAM_BLU. */
export const TEAM_COLOR: Record<Team, string> = {
	blu: "#5885A2",
	red: "#B8383B",
};
/** The Titan+ heart (custom4 flag) and the Titan+ prefix pink. */
export const PLUS_PINK = "#EF4293";

const HEX6 = /^#?([0-9a-f]{6})$/i;

/** "#RRGGBB" for a saved colour ("ff8800" or "#ff8800"), else null. */
export function hexOf(value: string | null | undefined): string | null {
	const match = HEX6.exec((value ?? "").trim());
	return match ? `#${match[1]?.toUpperCase()}` : null;
}

/** Titan_FormatNumber: 12345 -> "12,345". */
export function formatNumber(value: number): string {
	const whole = Math.trunc(value);
	const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return whole < 0 ? `-${digits}` : digits;
}

const TIER_COLORS = [
	"#B0C3D9",
	"#5E98D9",
	"#4B69FF",
	"#8847FF",
	"#D32CE6",
	"#EB4B4B",
] as const;
const BAND_COLORS = ["#9F5538", "#AFBDC3", "#CCA917"] as const;

/** Format_LevelTier: the "Lvl 12 ★ | " chat prefix for `level`. */
export function levelTierRuns(input: number): Run[] {
	const level = Math.max(1, Math.trunc(input));
	const bar = { color: WHITE, text: "| " };
	if (level <= 1200) {
		const tier = Math.trunc((level - 1) / 150);
		const shown = level - tier * 150;
		const color = TIER_COLORS[Math.trunc((shown - 1) / 25)] ?? WHITE;
		return [{ color, text: `Lvl ${shown} ${"★".repeat(tier)}` }, bar];
	}
	if (level <= 2700) {
		const band = Math.trunc((level - 1201) / 500);
		const base = 1200 + band * 500;
		const count = Math.trunc((level - base - 1) / 100) + 1;
		const shown = level - (base + (count - 1) * 100);
		return [
			{
				color: BAND_COLORS[band] ?? WHITE,
				text: `Lvl ${shown} ${"★".repeat(count)}`,
			},
			bar,
		];
	}
	if (level <= 3200) {
		const count = Math.trunc((level - 2701) / 100) + 1;
		const shown = level - (2700 + (count - 1) * 100);
		return [
			{ color: "#30405F", text: `Lvl ${shown} ` },
			{ color: "#CCA917", text: "★".repeat(count) },
			bar,
		];
	}
	const count = level > 3600 ? 5 : Math.trunc((level - 3201) / 100) + 1;
	const shown =
		level > 3600 ? level - 3600 : level - (3200 + (count - 1) * 100);
	const stars: Run[] = Array.from({ length: count }, (_, i) => ({
		color: i % 2 === 0 ? "#BBD3FF" : "#D5C68C",
		text: "★",
	}));
	return [{ color: "#343846", text: `Lvl ${shown} ` }, ...stars, bar];
}

/** The chat prefix choices a preview can show without live game stats. */
export const SHOWN_PREFIXES = new Set([-1, 1, 2, 21]);

/**
 * Format_Prefix for the choices in SHOWN_PREFIXES (None, Level Tier, Level,
 * Titan+); null for one that needs live stats (XP, ranks, kills, country) or
 * is picked at random.
 */
export function prefixRuns(
	prefix: number,
	player: { level: number; plus: boolean }
): Run[] | null {
	switch (prefix) {
		case -1:
			return [];
		case 1:
			return levelTierRuns(player.level);
		case 2:
			return [
				{ color: CHAT_DEFAULT, text: `Lvl ${formatNumber(player.level)} | ` },
			];
		case 21:
			// Format_Special: the tag when eligible, else "I ♥ Titan+ | ".
			return player.plus
				? [
						{ color: PLUS_PINK, text: "Titan+ " },
						{ color: WHITE, text: "| " },
					]
				: [
						{ color: CHAT_DEFAULT, text: "I " },
						{ color: PLUS_PINK, text: "♥ " },
						{ color: WHITE, text: "Titan+ | " },
					];
		default:
			return null;
	}
}

export interface ChatPlayer {
	/** Titan+ custom tag (customTitle), shown without brackets. */
	customTag?: string;
	/** Its colour (customTitleColor); white when unset. */
	customTagColor?: string;
	level: number;
	name: string;
	plus: boolean;
	/** The chatPrefix setting. */
	prefix: number;
	/** The Titan+ colour of the prefix (chatPrefixColor); its own when unset. */
	prefixColor?: string;
	team: Team;
}

/** Format_PaintPrefix: the special tags (YouTube to Contributor) keep their colours. */
const keepsColours = (prefix: number) => prefix >= 19 && prefix <= 26;

function paintedPrefix(player: ChatPlayer): Run[] {
	const runs = prefixRuns(player.prefix, player) ?? [];
	const color =
		player.plus && !keepsColours(player.prefix)
			? hexOf(player.prefixColor)
			: null;
	return color ? runs.map(({ text }) => ({ color, text })) : runs;
}

/**
 * Format_ChatName: prefix, then Format_Name's symbols (the Titan+ heart and
 * the custom tag) and the name in its team colour. The website name colour
 * is not used in game.
 */
export function chatNameRuns(player: ChatPlayer): Run[] {
	const runs = [...paintedPrefix(player)];
	if (player.plus) {
		runs.push({ color: PLUS_PINK, text: "❤" });
	}
	const tag = (player.customTag ?? "").trim();
	if (tag) {
		runs.push({
			color: hexOf(player.customTagColor) ?? WHITE,
			text: `${tag} `,
		});
	}
	runs.push({ color: TEAM_COLOR[player.team], text: player.name });
	return runs;
}

/** Say_Broadcast: name, the " : " divider, then the message in white. */
export function sayLineRuns(player: ChatPlayer, message: string): Run[] {
	return [
		...chatNameRuns(player),
		{ color: WHITE, text: " : " },
		{ color: WHITE, text: message },
	];
}

/** Hud_FormatRanks for a player whose only rank is known from Titan+. */
export function hudRanks(plus: boolean): string {
	return plus ? "Titan+" : "Titan";
}

/** The Titan+ HUD colour, or white without Titan+ or a colour. */
export function hudColor(plus: boolean, color: string | null | undefined) {
	return (plus && hexOf(color)) || WHITE;
}

/**
 * target.sp: what a teammate sees when aiming at you, in your Target HUD
 * colour. The empty badge and AFK lines are left out.
 */
export function targetHudLines(player: {
	level: number;
	plus: boolean;
	status: string;
}): string[] {
	const lines = [
		`Level ${formatNumber(player.level)} ${hudRanks(player.plus)}`,
	];
	const status = player.status.trim();
	if (status) {
		lines.push(status);
	}
	return lines;
}

/** Hud_Progression: the XP inside the current level and the level span. */
export function progression(score: number): { current: number; span: number } {
	if (score <= 25_000) {
		return { current: score % 1000, span: 1000 };
	}
	return { current: (score - 25_000) % 20_000, span: 20_000 };
}

/** Level_FormatBar: "<current> " then ten cells, filled up to the part. */
export function levelBar(currentText: string, part: number): string {
	let bar = `${currentText} `;
	for (let i = 0; i < 100; i += 10) {
		bar += i <= part ? "▬" : "  ";
	}
	return bar;
}

/**
 * Level_Draw for the levelHud mode (0 off, 1 level and bar, 2 level and XP,
 * 3 bar, 4 XP, 5 level), with no XP gain and no supercharge showing.
 */
export function levelHudLines(input: {
	level: number;
	mode: number;
	percent: boolean;
	plus: boolean;
	score: number;
}): string[] {
	const { current, span } = progression(Math.max(0, input.score));
	const part = (100 * current) / span;
	const currentText = formatNumber(current);
	const spanText = formatNumber(span);
	const percent = input.percent ? ` (${part.toFixed(1)}%)` : "";
	const head = `Level ${formatNumber(input.level)} ${hudRanks(input.plus)}`;
	const bar = levelBar(currentText, part);
	const line = `${bar} ${spanText}${percent}`;
	switch (input.mode) {
		case 1:
			return [head, line];
		case 2:
			return [head, `${currentText}/${spanText}${percent}`];
		case 3:
			return [line];
		case 4:
			return [`${currentText}/${spanText}${percent}`];
		case 5:
			return [head];
		default:
			return [];
	}
}

/** fakeitem.sp quality colours. */
export const ITEM_QUALITIES = [
	{ color: "#B2B2B2", label: "Normal" },
	{ color: "#FFD700", label: "Unique" },
	{ color: "#476291", label: "Vintage" },
	{ color: "#4D7455", label: "Genuine" },
	{ color: "#CF6A32", label: "Strange" },
	{ color: "#8650AC", label: "Unusual" },
	{ color: "#38F3AB", label: "Haunted" },
	{ color: "#AA0000", label: "Collector's" },
	{ color: "#FAFAFA", label: "Decorated" },
	{ color: "#70B04A", label: "Community" },
	{ color: "#70B04A", label: "Self-Made" },
	{ color: "#A50F79", label: "Valve" },
] as const;

/** fakeitem.sp methods, as printed. */
export const ITEM_METHODS = [
	"has found:",
	"has crafted:",
	"has traded for:",
	"has purchased:",
	"has unboxed:",
	"has received a gift:",
	"has earned:",
	"has been refunded:",
	"has wrapped a gift:",
] as const;

/**
 * fakeitem.sp: "%s%N\x01 %s %s%s": the name in #FF4040 (RED) or #99CCFF
 * (BLU), the method in the default colour, the item in its quality colour.
 */
export function fakeItemRuns(input: {
	item: string;
	method: string;
	name: string;
	qualityColor: string;
	team: Team;
}): Run[] {
	return [
		{ color: input.team === "blu" ? "#99CCFF" : "#FF4040", text: input.name },
		{ color: CHAT_DEFAULT, text: ` ${input.method} ` },
		{ color: input.qualityColor, text: input.item },
	];
}
