// Staff tunables of contracts (`ContractsConfig`, one document): how many
// contracts a player holds at once, the side contract daily cap and the range
// of the community week's reward multiplier (#148). Read by `contracts.accept`,
// the hub, the community refresh job and the admin page; written only by `updateContractsConfig` (admin, audited).

import {
	DEFAULT_COMMUNITY_MULTIPLIER_MAX,
	DEFAULT_COMMUNITY_MULTIPLIER_MIN,
} from "@hype/contracts/community-rewards";
import { DAY } from "@hype/contracts/contract-time";
import type { ContractsSettings } from "@hype/contracts/contracts-hub-staff";
import { DomainError } from "@hype/contracts/errors";
import {
	CONTRACTS_CONFIG_KEY,
	ContractRunModel,
	ContractsConfigModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import {
	DEFAULT_CONTRACT_PLACES,
	DEFAULT_CONTRACT_PLACES_PLUS,
	DEFAULT_SIDE_CONTRACTS_PER_DAY,
} from "@hype/game-contract";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { isPlusActive } from "../../core/badges";
import { opt } from "./contract-info";

type Session = mongoose.ClientSession;

export type { ContractsSettings } from "@hype/contracts/contracts-hub-staff";

export async function contractsConfig(
	session?: Session
): Promise<ContractsSettings> {
	const doc = await ContractsConfigModel.findOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{
			communityMultiplierMax: 1,
			communityMultiplierMin: 1,
			places: 1,
			placesPlus: 1,
			sidePerDay: 1,
		},
		opt(session)
	).lean<Partial<ContractsSettings>>();
	return {
		communityMultiplierMax:
			doc?.communityMultiplierMax ?? DEFAULT_COMMUNITY_MULTIPLIER_MAX,
		communityMultiplierMin:
			doc?.communityMultiplierMin ?? DEFAULT_COMMUNITY_MULTIPLIER_MIN,
		places: doc?.places ?? DEFAULT_CONTRACT_PLACES,
		placesPlus: doc?.placesPlus ?? DEFAULT_CONTRACT_PLACES_PLUS,
		sidePerDay: doc?.sidePerDay ?? DEFAULT_SIDE_CONTRACTS_PER_DAY,
	};
}

/** What each setting is called in the staff log. */
const SETTING_NAMES = {
	communityMultiplierMax: "highest community reward multiplier",
	communityMultiplierMin: "lowest community reward multiplier",
	places: "contract places",
	placesPlus: "contract places with Titan+",
	sidePerDay: "side contracts per day",
} as const satisfies Record<keyof ContractsSettings, string>;

/** Change the settings in `patch`; the others stay. */
export async function updateContractsConfig(
	patch: Partial<ContractsSettings>,
	actor: StaffActor,
	reason: string
): Promise<ContractsSettings> {
	const before = await contractsConfig();
	const after = { ...before, ...patch };
	if (after.communityMultiplierMin > after.communityMultiplierMax) {
		throw new DomainError(
			400,
			"BAD_MULTIPLIER_RANGE",
			"The lowest community reward multiplier can't be above the highest."
		);
	}
	const keys = Object.keys(SETTING_NAMES) as (keyof ContractsSettings)[];
	const changed = keys.filter((key) => after[key] !== before[key]);
	if (changed.length === 0) {
		return before;
	}
	await ContractsConfigModel.updateOne(
		{ key: CONTRACTS_CONFIG_KEY },
		{ $set: Object.fromEntries(changed.map((key) => [key, after[key]])) },
		{ upsert: true }
	);
	const words = changed.map(
		(key) => `${SETTING_NAMES[key]}: ${before[key]} to ${after[key]}`
	);
	await logStaffAction(actor, `changed the ${words.join(", ")} (${reason})`);
	return await contractsConfig();
}

/** The places every player has, and what Titan+ gives (never fewer). */
export const placesOf = (
	config: Pick<ContractsSettings, "places" | "placesPlus">,
	plusUntil: Date | null | undefined,
	at: Date
): { max: number; plusMax: number } => {
	const plusMax = Math.max(config.places, config.placesPlus);
	return {
		max: isPlusActive(plusUntil, at) ? plusMax : config.places,
		plusMax,
	};
};

/**
 * How many contracts a player may run at once at `at` (#1858). It only stops
 * new ones: those they hold stay when Titan+ ends.
 */
export async function contractPlaces(
	userId: mongoose.Types.ObjectId,
	at: Date,
	session?: Session
): Promise<number> {
	const config = await contractsConfig(session);
	const profile = await ProfileModel.findOne(
		{ userId },
		{ plusUntil: 1 },
		opt(session)
	).lean<{ plusUntil?: Date | null }>();
	return placesOf(config, profile?.plusUntil, at).max;
}

/** Start of the UTC day of `at` (the side contract cap resets then). */
export const utcDayStart = (at: Date): Date =>
	new Date(Math.floor(at.getTime() / DAY) * DAY);

/** Side contracts the player started since the start of the UTC day. */
export async function sideStartedToday(
	userId: mongoose.Types.ObjectId,
	at: Date,
	session?: Session
): Promise<number> {
	return await ContractRunModel.countDocuments(
		{
			acceptedAt: { $gte: utcDayStart(at), $lte: at },
			category: "side",
			userId,
		},
		opt(session)
	);
}
