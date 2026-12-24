// Every kind of card: how to build it, how tall it is, the pictures and flags
// it needs and what to call the file.
import { BOARD_TITLES } from "../definitions";
import { levelText } from "../text";
import type { CardAssets, CardSpec } from "./frame";
import type { CardNode } from "./h";
import { leaderboardCard, leaderboardHeight } from "./leaderboard-card";
import { panelCard, panelFlags, panelHeight, panelImages } from "./panel";
import { RANK_CARD_HEIGHT, rankCard } from "./rank-card";

export interface CardKind<S extends CardSpec = CardSpec> {
	build: (spec: S, assets: CardAssets) => CardNode;
	/** Alt text of the picture. */
	describe: (spec: S) => string;
	filename: (spec: S) => string;
	/** Country codes of the flags on the card. */
	flags: (spec: S) => (string | null | undefined)[];
	/** Card height in CSS pixels. */
	height: (spec: S) => number;
	/** Pictures on the card: Steam or Titan 3D avatars, or paths of the website. */
	images: (spec: S) => (string | null | undefined)[];
}

const CARDS: {
	[K in CardSpec["kind"]]: CardKind<Extract<CardSpec, { kind: K }>>;
} = {
	leaderboard: {
		build: leaderboardCard,
		describe: (s) =>
			`Leaderboard card: ${BOARD_TITLES[s.board]}, top ${s.rows.length}`,
		filename: (s) => `leaderboard-${s.board}.png`,
		flags: (s) => s.rows.map((r) => r.countryCode),
		height: (s) => leaderboardHeight(s.rows.length),
		images: () => [],
	},
	panel: {
		build: panelCard,
		describe: (s) =>
			`${s.title} card${s.right ? `: ${s.right}` : ""}`.slice(0, 200),
		filename: (s) => `${s.name}.png`,
		flags: panelFlags,
		height: panelHeight,
		images: panelImages,
	},
	rank: {
		build: rankCard,
		describe: ({ player: p }) =>
			`Rank card: #${p.rank.overall} of ${p.rank.total}, level ${levelText(p)}`,
		filename: () => "rank.png",
		flags: (s) => [s.player.country?.code],
		height: () => RANK_CARD_HEIGHT,
		images: (s) => [s.player.avatar],
	},
};

/** The entry of a card's kind. */
export const cardKind = <S extends CardSpec>(spec: S): CardKind<S> =>
	CARDS[spec.kind] as unknown as CardKind<S>;
