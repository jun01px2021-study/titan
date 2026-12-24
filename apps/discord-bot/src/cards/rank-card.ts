// The /rank card: who the player is, where they stand and their numbers.
import { cleanName, countryCode, levelText, num } from "../text";
import {
	type CardAssets,
	type CardSpec,
	flagImage,
	header,
	label,
	page,
} from "./frame";
import { type CardNode, h, type Style } from "./h";
import { NAME_LINE, oneLine, picture, tiles } from "./parts";
import { COLORS, FONT } from "./theme";

export const RANK_CARD_HEIGHT = 400;
const AVATAR = 116;

type RankSpec = Extract<CardSpec, { kind: "rank" }>;

const PLACE_LINE: Style = {
	color: COLORS.mutedForeground,
	fontSize: 17,
	fontWeight: 500,
	minWidth: 0,
};

export function rankCard(spec: RankSpec, assets: CardAssets): CardNode {
	const p = spec.player;
	const name = cleanName(p.name) || "Unnamed";
	const code = countryCode(p.country?.code);
	const place =
		p.country && p.rank.country !== null
			? `#${num(p.rank.country)} in ${cleanName(p.country.name)}`
			: null;
	const region = p.rank.region
		? `#${num(p.rank.region.rank)} in ${cleanName(p.rank.region.name)}`
		: null;
	const overall = `#${num(p.rank.overall)}`;
	const right = p.private
		? h(
				{
					backgroundColor: COLORS.secondary,
					borderRadius: 999,
					padding: "6px 12px",
				},
				label("Private profile · only you see this", { fontSize: 12 })
			)
		: label(spec.site, { letterSpacing: 0.5, textTransform: "none" });

	return page(
		RANK_CARD_HEIGHT,
		header(right),
		h(
			{ alignItems: "center", gap: 24, marginTop: 26 },
			picture(assets.image(p.avatar), name, AVATAR),
			h(
				{ flexDirection: "column", flexGrow: 1, gap: 5, minWidth: 0 },
				h(
					{
						color: COLORS.foreground,
						fontSize: name.length > 16 ? 28 : 40,
						fontWeight: 700,
						lineHeight: NAME_LINE,
						maxWidth: 400,
						overflow: "hidden",
						textOverflow: "ellipsis",
						whiteSpace: "nowrap",
					},
					name
				),
				place
					? h(
							{
								alignItems: "center",
								color: COLORS.mutedForeground,
								fontSize: 19,
								fontWeight: 500,
								gap: 10,
							},
							flagImage(assets, code, 27),
							oneLine(place)
						)
					: null,
				region ? h(PLACE_LINE, oneLine(region)) : null
			),
			h(
				{ alignItems: "flex-end", flexDirection: "column", gap: 2 },
				label("Rank"),
				h(
					{
						color: COLORS.brand,
						fontFamily: FONT.display,
						fontSize: overall.length > 6 ? 40 : 52,
						fontWeight: 800,
						lineHeight: 1.05,
					},
					overall
				),
				h(
					{ color: COLORS.mutedForeground, fontSize: 16, fontWeight: 500 },
					`of ${num(p.rank.total)} players`
				)
			)
		),
		h(
			{ flexDirection: "column", marginTop: "auto" },
			tiles([
				{ label: "Level", value: levelText(p) },
				{ currency: "xp", label: "XP", value: num(p.score) },
				{ label: "Kills", value: num(p.kills) },
				{ label: "Deaths", value: num(p.deaths) },
				{ label: "KDR", value: p.kdr.toFixed(2) },
			])
		)
	);
}
