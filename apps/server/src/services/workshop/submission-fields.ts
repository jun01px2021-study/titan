// What a workshop submission is written from: the validated input and the
// stored fields it becomes. Used by ./submission-create and the edit in
// ./submissions.
import { normalizeItemDescription } from "@hype/contracts/item-description";
import { WORKSHOP_MISSION_ERROR_CODES } from "@hype/contracts/workshop";
import type { DesignInput } from "@hype/contracts/workshop-designs";
import {
	WorkshopImageModel,
	WorkshopStatModel,
	type WorkshopType,
} from "@hype/db";

import {
	type ClientSession,
	normalizeTags,
	type ObjectId,
	WorkshopError,
} from "./common";
import { deriveItemFunction } from "./submission-rules";

export interface SubmissionInput {
	chatdyeColor?: string;
	creator: boolean;
	description: string;
	/** Made in the Item Designer (./designer): decides the item fields. */
	designer?: DesignInput;
	file: string;
	itemDescription: string;
	itemImage: string;
	itemName: string;
	/** Suggested shop price in cents. */
	itemPrice: number;
	itemRarity: string;
	itemType: string;
	mapTypes: string[];
	missionTypes: string[];
	namedyeBlu?: string;
	namedyeRed?: string;
	nametagColor?: string;
	screenshots: { description: string; title: string; url: string }[];
	source: string;
	tags: string[];
	thumbnail: string;
	title: string;
	type: WorkshopType;
	weaponClass: string[];
	weaponDescription: string;
	weaponImage: string;
	weaponName: string;
	weaponRarity: string;
	weaponSlot: string;
	weaponStats: { description: string; type: string }[];
}

/** The stored fields of a submission (pure; exported for tests). */
export function fieldsOf(input: SubmissionInput) {
	const isItem = input.type === "Item";
	const isWeapon = input.type === "Weapon";
	return {
		author: input.creator,
		description: input.description,
		file: input.file,
		// The shop text: LF line breaks once, as the store item keeps it (#1257).
		itemDescription: isItem
			? normalizeItemDescription(input.itemDescription)
			: "",
		itemFunction: isItem ? deriveItemFunction(input.itemType, input) : "",
		itemImage: isItem ? input.itemImage : "",
		itemName: isItem ? input.itemName : "",
		itemPrice: isItem ? input.itemPrice : 0,
		itemRarity: isItem ? input.itemRarity : "",
		itemType: isItem ? input.itemType : "",
		mapTypes: input.type === "Map" ? input.mapTypes : [],
		missionTypes: input.type === "Mission" ? input.missionTypes : [],
		source: input.source,
		tags: normalizeTags(input.tags),
		thumbnail: input.thumbnail,
		title: input.title.trim(),
		type: input.type,
		weaponClass: isWeapon ? input.weaponClass : [],
		weaponDescription: isWeapon ? input.weaponDescription : "",
		weaponImage: isWeapon ? input.weaponImage : "",
		weaponName: isWeapon ? input.weaponName : "",
		weaponRarity: isWeapon ? input.weaponRarity : "",
		weaponSlot: isWeapon ? input.weaponSlot : "",
	};
}

/** Missions come from the Mission Maker, which sends a saved one (#1531). */
export const pickAMissionError = () =>
	new WorkshopError(
		422,
		WORKSHOP_MISSION_ERROR_CODES.pickAMission,
		"Pick one of your saved missions to send in"
	);

/** The screenshots and weapon stats of a submission, in the order sent. */
export async function insertParts(
	session: ClientSession,
	workshopId: ObjectId,
	input: Pick<SubmissionInput, "screenshots" | "type" | "weaponStats">
): Promise<void> {
	if (input.screenshots.length) {
		await WorkshopImageModel.insertMany(
			input.screenshots.map((s, position) => ({ ...s, position, workshopId })),
			{ session }
		);
	}
	if (input.type === "Weapon" && input.weaponStats.length) {
		await WorkshopStatModel.insertMany(
			input.weaponStats.map((s, position) => ({ ...s, position, workshopId })),
			{ session }
		);
	}
}
