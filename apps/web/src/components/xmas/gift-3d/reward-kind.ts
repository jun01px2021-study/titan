// What rises out of the 3D present, worked out from the reward's own data.
// Pure: no three.js, so the choice is tested on its own.
//
// - A TF2 item (its art is a TF2 backpack icon) shows its real model, the
//   GLB of the same path in the TF2 asset pipeline (@hype/tf-stage).
// - Any other titan item, a chest or a flair shows its art on a lit card in
//   its quality colour.
// - Credits, gems, Lucky Coins and Titan Plus are a 3D token.

import type { AdventRewardView } from "@hype/contracts/advent";
import type { SantaParcelItem } from "@hype/contracts/secret-santa";

export type GiftToken = "credits" | "gems" | "luckycoins" | "plus";

export type GiftReward =
	| {
			/** The item's art, for the card when the model fails to load. */
			image: string;
			kind: "model";
			/** TF2 model path under models/, without .mdl. */
			model: string;
			name: string;
			quality: string;
	  }
	| {
			image: string | null;
			kind: "card";
			/** Drawn on the card when there is no art (flairs have none). */
			mark: "item" | "chest" | "flair";
			name: string;
			quality: string;
	  }
	| { kind: "token"; token: GiftToken };

/**
 * TF2 backpack icons sit under "backpack/" (the catalog's `i`), either raw
 * or served from the asset base as "<base>/icons/backpack/….webp". The
 * model is the same path without "backpack/" (the catalog's `m` for hats,
 * misc items and most weapons).
 */
const BACKPACK_ICON =
	/^(?:.*\/)?(?:icons\/|materials\/)?backpack\/([\w/.-]+?)(?:_large)?(?:\.(?:webp|png|vtf))?$/i;

const BACKSLASHES = /\\/g;
const QUERY = /[?#]/;

/**
 * The model files to try for a TF2 model path: the path itself, then the
 * folder form weapons use ("weapons/c_models/c_bat" is
 * "weapons/c_models/c_bat/c_bat").
 */
export function modelCandidates(model: string): string[] {
	const name = model.split("/").pop() ?? "";
	return name ? [model, `${model}/${name}`] : [model];
}

/** The TF2 model path an item's art points at, or null for titan art. */
export function tf2ModelOf(image: string | null | undefined): string | null {
	if (!image) {
		return null;
	}
	const path = image.split(QUERY)[0] ?? "";
	const match = BACKPACK_ICON.exec(path.replace(BACKSLASHES, "/"));
	const model = match?.[1];
	return model?.includes("/") ? model : null;
}

/** An item: its model when it is a TF2 item, else its art on a card. */
function itemReward(item: {
	chest?: boolean;
	image: string;
	name: string;
	quality: string;
}): GiftReward {
	const model = item.chest ? null : tf2ModelOf(item.image);
	if (model) {
		return {
			image: item.image,
			kind: "model",
			model,
			name: item.name,
			quality: item.quality,
		};
	}
	return {
		image: item.image || null,
		kind: "card",
		mark: item.chest ? "chest" : "item",
		name: item.name,
		quality: item.quality,
	};
}

/** What one advent reward part shows. */
export function adventReward(part: AdventRewardView): GiftReward {
	switch (part.kind) {
		case "item":
			return itemReward(part);
		case "flair":
			return {
				image: null,
				kind: "card",
				mark: "flair",
				name: part.name,
				quality: part.quality,
			};
		default:
			return { kind: "token", token: part.kind };
	}
}

/** What one Secret Santa item shows. */
export function santaReward(item: SantaParcelItem): GiftReward {
	return itemReward({
		chest: item.type === "Chest",
		image: item.image,
		name: item.name,
		quality: item.quality,
	});
}

/** One key per look, so the scene builds a reward only when it changes. */
export function rewardKey(reward: GiftReward | null | undefined): string {
	if (!reward) {
		return "";
	}
	switch (reward.kind) {
		case "model":
			return `model:${reward.model}`;
		case "card":
			return `card:${reward.mark}:${reward.image ?? ""}:${reward.quality}:${reward.name}`;
		default:
			return `token:${reward.token}`;
	}
}
