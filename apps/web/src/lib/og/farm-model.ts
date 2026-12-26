/**
 * The share card of a player's farm in the farm world (#435): whose it is,
 * what grows in its beds now and how much it has harvested. Pure;
 * load-arcade.ts reads the data.
 */
import type { FarmVisit } from "@hype/contracts/farm-world";

import {
	cropSrc,
	type FarmStage,
} from "@/components/arcade/farm/farm-art-crops";

import { knownName } from "./arcade-parts";
import type { DetailCardModel } from "./detail-card";
import { countOf, formatCount } from "./text";

export const FARM_STEAM_ID_RE = /^\d{17}$/;

/** Dry soil: the light ground the green plants stand out on. */
const SOIL = "#c9b48a";

/** What grows, each crop named once. */
function growingText(crops: FarmVisit["crops"]): string {
	const names = [...new Set(crops.map((crop) => crop.name))];
	return names.length > 0
		? `Growing now: ${names.join(", ")}.`
		: "Nothing grows in its beds right now.";
}

export function farmCard(farm: FarmVisit): DetailCardModel {
	const name = knownName(farm.player);
	const title = name ? `${name}'s farm` : "A farm in Titan Farm";
	const text = growingText(farm.crops);
	return {
		alt: `${title} on titan.tf. ${text}`,
		art: {
			items: farm.crops.map(({ id, stage }) => ({
				color: SOIL,
				src: cropSrc(id, stage as FarmStage),
				trim: true,
			})),
			kind: "items",
		},
		facts: [
			{
				label: farm.harvests === 1 ? "Harvest" : "Harvests",
				value: formatCount(farm.harvests),
			},
			{
				label: "Growing",
				value: `${farm.crops.length} of ${countOf(farm.beds, "bed")}`,
			},
		],
		kind: "Titan Farm",
		person: name ? { avatar: farm.player.avatar || null, name } : null,
		text,
		title,
	};
}
