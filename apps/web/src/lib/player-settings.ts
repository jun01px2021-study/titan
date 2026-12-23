/**
 * What the settings pages read from the shared list of player settings
 * (`@hype/contracts/player-settings`): sections, names and the words that say
 * why something is locked. React-free. It holds the whole list, so code every
 * page loads does not import it (components/core/use-player-settings.ts).
 */
import {
	PLAYER_SETTING_SECTIONS,
	PLAYER_SETTINGS,
	type PlayerSetting,
	type PlayerSettingKey,
	type PlayerSettingsPatch,
	playerSettingsFor,
	type SettingAccess,
	type SettingSectionId,
	type SettingSurface,
} from "@hype/contracts/player-settings";

export type ListedSetting = PlayerSetting & { key: PlayerSettingKey };
export type SettingValue = boolean | number | string;

const LIST: readonly ListedSetting[] = PLAYER_SETTINGS;

export function settingOf(key: PlayerSettingKey): ListedSetting {
	const setting = LIST.find((entry) => entry.key === key);
	if (!setting) {
		throw new Error(`Unknown setting: ${key}`);
	}
	return setting;
}

/** The settings of one section, for one surface or for all, in list order. */
export const settingsIn = (
	section: SettingSectionId,
	surface?: SettingSurface
): ListedSetting[] =>
	(surface ? playerSettingsFor(surface) : LIST).filter(
		(setting) => setting.section === section
	);

/**
 * The Game page's sections. Titan+ extras are used by the game too, but have
 * their own page.
 */
export const gameSections = () =>
	PLAYER_SETTING_SECTIONS.filter(({ id }) => id !== "plus")
		.map((section) => ({
			...section,
			settings: settingsIn(section.id, "game"),
		}))
		.filter(({ settings }) => settings.length > 0);

const FIRST_LETTER = /^\p{L}/u;

/** "Custom Title Colour" as the website writes it: "Custom title colour". */
export const sentenceLabel = (label: string): string =>
	label
		.split(" ")
		.map((word, index) => {
			if (word === "Hud") {
				return "HUD";
			}
			return index === 0
				? word
				: word.replace(FIRST_LETTER, (letter) => letter.toLowerCase());
		})
		.join(" ");

/** The list's name of one option of a choice; the value itself when it has none. */
export function optionLabel(
	key: PlayerSettingKey,
	value: number | string
): string {
	const setting = settingOf(key);
	const option =
		setting.type === "choice"
			? setting.options.find((entry) => entry.value === value)
			: undefined;
	return option?.label ?? String(value);
}

const LOCK_REASONS: Record<SettingAccess, string> = {
	admin: "Admins only",
	everyone: "Not available",
	mod: "Staff only",
	plus: "Needs Titan+",
	root: "Developers only",
};

/** Why a setting or an option is locked. */
export const lockReason = (access: SettingAccess = "everyone"): string =>
	LOCK_REASONS[access];

/** A setting that hangs on another one's choice is left out while it does nothing. */
export const isOffered = (
	{ shownWhen }: Pick<PlayerSetting, "shownWhen">,
	values: Readonly<Record<string, SettingValue>>
): boolean => !shownWhen || values[shownWhen.key] === shownWhen.value;

/** A change of one setting as the API takes it. */
export const patchOf = (
	key: PlayerSettingKey,
	value: SettingValue
): PlayerSettingsPatch => ({ [key]: value }) as PlayerSettingsPatch;
