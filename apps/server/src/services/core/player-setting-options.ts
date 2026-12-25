// Who may use a setting, and which options of a choice they may pick: its
// access, what it shows of them (#814) and what staff switched off (#2013).
import { hasRole } from "@hype/auth";
import type {
	ChatPrefixNeed,
	PlayerSetting,
	PlayerSettingKey,
	SettingAccess,
	SettingOption,
} from "@hype/contracts/player-settings";

/** What decides which settings a player may use. `plus` already counts staff (`isPlus`). */
export interface SettingsViewer {
	/** The feature flags, for the options with a `flag` (#2013); all on when left out. */
	flags?: Readonly<Partial<Record<string, boolean>>>;
	/** What they have for the chat prefixes with a `needs` (chat-prefixes.ts); none when left out. */
	held?: ReadonlySet<ChatPrefixNeed>;
	plus: boolean;
	role: string | null | undefined;
}

/** May this player use a setting or option with this access? */
export const mayUse = (
	access: SettingAccess | undefined,
	viewer: SettingsViewer
): boolean => {
	if (access === undefined || access === "everyone") {
		return true;
	}
	return access === "plus" ? viewer.plus : hasRole(viewer.role, access);
};

/** Did staff switch this option off for everyone (#2013)? */
const isSwitchedOff = (
	{ flag }: SettingOption,
	viewer: SettingsViewer
): boolean => flag !== undefined && viewer.flags?.[flag] === false;

/** May this player pick this option: its access, and what it shows of them (#814). */
const mayPick = (option: SettingOption, viewer: SettingsViewer): boolean =>
	!isSwitchedOff(option, viewer) &&
	mayUse(option.access, viewer) &&
	(option.needs === undefined || viewer.held?.has(option.needs) === true);

/** A stored choice staff switched off since then reads as the default. */
export const shownValue = <V>(
	setting: PlayerSetting & { key: PlayerSettingKey },
	value: V,
	viewer: SettingsViewer
) =>
	setting.type === "choice" &&
	setting.options.some(
		(option) => option.value === value && isSwitchedOff(option, viewer)
	)
		? setting.default
		: value;

export const lockedOptionsOf = (
	setting: PlayerSetting,
	viewer: SettingsViewer
) =>
	setting.type === "choice"
		? setting.options
				.filter((option) => !mayPick(option, viewer))
				.map((option) => option.value)
		: [];
