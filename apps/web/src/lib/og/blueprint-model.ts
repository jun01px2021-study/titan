/**
 * The share card and search text of a blueprint (#435): what goes in and what
 * comes out. The recipes are titan.tf's own, so no maker is named. Pure;
 * load-workshop.ts reads the data.
 */
import type { Blueprint, BlueprintOutput } from "@hype/contracts/blueprints";
import { qualityColor } from "@hype/contracts/items";

import { recipeText } from "@/components/blueprints/group";
import { outputPhrase } from "@/components/blueprints/labels";
import { formatCredits } from "@/lib/format";
import { itemImageUrl } from "@/lib/items";
import { sentences } from "@/lib/seo-schema-workshop";

import type { DetailArt, DetailCardModel } from "./detail-card";
import { GRID_MAX } from "./detail-layout";
import { countOf, formatCount } from "./text";

const FACTS_MAX = 3;

/** The item it makes, or the first items its random result can be. */
function outputArt(output: BlueprintOutput): DetailArt {
	if (output.kind === "fixed") {
		return {
			color: qualityColor(output.item.quality),
			kind: "item",
			src: itemImageUrl(output.item.image),
		};
	}
	const shown = output.entries.slice(0, GRID_MAX);
	return {
		...(output.entries.length > shown.length
			? { caption: `1 of ${countOf(output.entries.length, "item")}` }
			: {}),
		items: shown.map(({ item }) => ({
			color: qualityColor(item.quality),
			src: itemImageUrl(item.image),
		})),
		kind: "items",
	};
}

/** The figures of what comes out. */
function outputFacts(output: BlueprintOutput) {
	if (output.kind === "fixed") {
		return [{ label: "You get", value: formatCount(output.quantity) }];
	}
	return [
		{ label: "Possible items", value: formatCount(output.entries.length) },
		...(output.average > 0
			? [{ label: "Average worth", value: formatCredits(output.average) }]
			: []),
	];
}

/** A random result can cost credits on top of the items (`tradeUpFee`). */
const CREDITS_TOO =
	", plus credits when they are worth less than the average result";

/** "Needs 3 × Scrap Dust. Gives 1 × Refined Dust." */
function needsAndGives(blueprint: Blueprint): string {
	const { output } = blueprint;
	const more = output.kind === "pool" && output.average > 0 ? CREDITS_TOO : "";
	return `Needs ${recipeText(blueprint)}${more}. Gives ${outputPhrase(output)}.`;
}

/** The card of a blueprint. */
export function blueprintCard(blueprint: Blueprint): DetailCardModel {
	const { dailyLimit, inputs, name, output } = blueprint;
	const items = inputs.reduce((sum, input) => sum + input.count, 0);
	return {
		alt: `${name}, a blueprint that turns ${recipeText(blueprint)} into ${outputPhrase(output)}, on titan.tf.`,
		art: outputArt(output),
		facts: [
			{ label: "Items needed", value: formatCount(items) },
			...outputFacts(output),
			...(dailyLimit === null
				? []
				: [{ label: "Per day", value: formatCount(dailyLimit) }]),
		].slice(0, FACTS_MAX),
		kind: "Blueprint",
		text: needsAndGives(blueprint),
		title: name,
	};
}

/** The description of a blueprint's page: the recipe, then its own text. */
export const blueprintDescription = (blueprint: Blueprint): string =>
	sentences(needsAndGives(blueprint), blueprint.description);
