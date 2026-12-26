import { DomainError } from "@hype/contracts/errors";
import { FARM_DRIP_SECONDS } from "@hype/contracts/farm-catalog";

/**
 * Domain error of the farm services (no HTTP dependencies, so the services
 * stay unit-testable). The global `onError` renders it on the website; the
 * game API turns it into `rejected <code>` (4xx status + code).
 */
export class FarmError extends DomainError {
	declare readonly status: 400 | 403 | 404 | 409;
	constructor(status: FarmError["status"], code: string, message: string) {
		super(status, code, message);
		this.name = "FarmError";
	}
}

/** Every code the farm routes and events can answer with (OpenAPI + docs). */
export const FARM_ERRORS = {
	alreadyCheckedIn: () =>
		new FarmError(
			409,
			"ALREADY_CHECKED_IN",
			"You already checked in today. Come back tomorrow."
		),
	alreadyRipe: () =>
		new FarmError(409, "CROP_RIPE", "It is ready. Harvest it first."),
	alreadyWateredFriend: () =>
		new FarmError(
			409,
			"FRIEND_ALREADY_WATERED",
			"You already watered this friend's crop today."
		),
	bedInUse: () =>
		new FarmError(
			409,
			"FIELD_IN_USE",
			"Something is already growing in this bed. Harvest it first, or plant in another bed."
		),
	buildingNotForSale: () =>
		new FarmError(
			409,
			"BUILDING_NOT_FOR_SALE",
			"That building already stands on your farm."
		),
	busy: () =>
		new FarmError(409, "FARM_BUSY", "Your farm changed. Please try again."),
	cannotWaterSelf: () =>
		new FarmError(400, "CANNOT_WATER_SELF", "Water your own crop instead."),
	fieldInUse: () =>
		new FarmError(
			409,
			"FIELD_IN_USE",
			"Every bed is in use. Harvest a crop before you plant again."
		),
	friendLimit: (perDay: number) =>
		new FarmError(
			409,
			"FRIEND_LIMIT",
			`You can water ${perDay} friends a day. Come back tomorrow.`
		),
	friendNoCrop: () =>
		new FarmError(
			409,
			"FRIEND_NO_CROP",
			"Your friend has nothing growing that needs water."
		),
	friendTooNew: (days: number) =>
		new FarmError(
			403,
			"FRIENDSHIP_TOO_NEW",
			`You must follow each other for ${days} days before you can water each other's crops.`
		),
	guildCropGrowing: () =>
		new FarmError(
			409,
			"GUILD_CROP_GROWING",
			"A crop already grows on your guild's land. Plant again once it is ripe."
		),
	guildCropRipe: () =>
		new FarmError(
			409,
			"CROP_RIPE",
			"This crop is ripe and needs no more water."
		),
	guildLandChanged: () =>
		new FarmError(
			409,
			"GUILD_LAND_CHANGED",
			"Your guild's land changed. Look again and retry."
		),
	guildLandOwned: () =>
		new FarmError(
			409,
			"GUILD_LAND_OWNED",
			"Your guild already owns land. A guild has one plot."
		),
	guildNoCrop: () =>
		new FarmError(409, "NO_CROP", "Nothing grows on your guild's land now."),
	guildNothingToCollect: () =>
		new FarmError(
			409,
			"NOTHING_TO_COLLECT",
			"There is nothing you can collect now."
		),
	guildPlotTaken: () =>
		new FarmError(
			409,
			"GUILD_PLOT_TAKEN",
			"Another guild owns this plot. Pick a free one."
		),
	guildUpkeepPaid: (weeks: number) =>
		new FarmError(
			409,
			"GUILD_UPKEEP_PAID",
			`Upkeep can be paid ${weeks} weeks ahead at most.`
		),
	landNotForSale: () =>
		new FarmError(
			409,
			"LAND_NOT_FOR_SALE",
			"That plot is not for sale. Buy the next one, or you have them all."
		),
	noBed: () =>
		new FarmError(400, "NO_BED", "You have no bed with that number."),
	noCrop: () => new FarmError(409, "NO_CROP", "Plant a seed first."),
	noDrips: () =>
		new FarmError(
			409,
			"NO_DRIPS",
			`You are out of drips. A new one comes every ${FARM_DRIP_SECONDS} seconds.`
		),
	noGuild: () => new FarmError(403, "NO_GUILD", "Join or start a guild first."),
	noGuildLand: () =>
		new FarmError(409, "NO_GUILD_LAND", "Your guild owns no land now."),
	noSeed: () =>
		new FarmError(
			409,
			"NO_SEED",
			"You have no seed of that crop. Find one or buy one in the Seed Shop."
		),
	notFriends: () =>
		new FarmError(
			403,
			"NOT_FRIENDS",
			"You can only water the crops of players who follow you back."
		),
	nothingToCollect: () =>
		new FarmError(
			409,
			"NOTHING_TO_COLLECT",
			"There is no idle pay to collect now."
		),
	notRipe: () =>
		new FarmError(409, "NOT_RIPE", "Your crop is not ready to harvest yet."),
	playerNotFound: () =>
		new FarmError(404, "PLAYER_NOT_FOUND", "No player with that Steam ID."),
	profileNotFound: () =>
		new FarmError(404, "PROFILE_NOT_FOUND", "Profile not found"),
	soilNotForSale: () =>
		new FarmError(
			409,
			"SOIL_NOT_FOR_SALE",
			"That soil does not go in this bed now. Soil goes up one step at a time."
		),
} as const;

/** `{ status, code }` pairs for `describe({ errors })`. */
export const farmErrorDocs = (
	...keys: (keyof typeof FARM_ERRORS)[]
): { code: string; status: number }[] =>
	keys.map((k) => {
		const e = (FARM_ERRORS[k] as (n: number) => FarmError)(0);
		return { code: e.code, status: e.status };
	});
