// The settings of the random weapons (#1838): the saved row over the defaults.
import {
	RANDOM_WEAPON_DEFAULTS,
	type RandomWeaponSettings,
	randomWeaponSettingsSchema,
} from "@hype/contracts/random-weapons";
import {
	RANDOM_WEAPON_SETTINGS_KEY,
	RandomWeaponSettingsModel,
} from "@hype/db";

import type { ClientSession } from "../items";

let onByDefault = true;

/**
 * Test-only: the preload (src/test-setup.ts) turns random weapons off, so a
 * suite about chests does not get one in 8 of 100 openings; the suites of the
 * random weapons turn them on. Production never calls this.
 */
export function setRandomWeaponsForTests(on: boolean): void {
	onByDefault = on;
}

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** `defaults` with every value `saved` has. An empty default (`ranges`) takes any key. */
function overlay(defaults: Loose, saved: unknown): Loose {
	if (!isObject(saved)) {
		return defaults;
	}
	const keys = Object.keys(defaults);
	if (keys.length === 0) {
		return saved;
	}
	return Object.fromEntries(
		keys.map((key) => {
			const own = defaults[key];
			const value = saved[key];
			if (isObject(own)) {
				return [key, overlay(own, value)];
			}
			return [key, value === undefined ? own : value];
		})
	);
}

/**
 * Settings from a saved row. One the contract refuses reads as the defaults,
 * so a bad write can never stop a chest from opening.
 */
export function mergeRandomWeaponSettings(
	saved: unknown
): RandomWeaponSettings {
	const parsed = randomWeaponSettingsSchema.safeParse(
		overlay(RANDOM_WEAPON_DEFAULTS, saved)
	);
	return parsed.success ? parsed.data : RANDOM_WEAPON_DEFAULTS;
}

export async function getRandomWeaponSettings(
	session?: ClientSession | null
): Promise<RandomWeaponSettings> {
	const row = await RandomWeaponSettingsModel.findOne(
		{ key: RANDOM_WEAPON_SETTINGS_KEY },
		{ settings: 1 },
		{ session }
	).lean<{ settings?: unknown }>();
	const settings = mergeRandomWeaponSettings(row?.settings);
	return row || onByDefault ? settings : { ...settings, enabled: false };
}
