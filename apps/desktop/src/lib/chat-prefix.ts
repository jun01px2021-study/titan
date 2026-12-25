// The chat prefixes a player may pick (#814): what shows in front of their
// name in game chat. Reading and saving the choice is in use-chat-prefix.ts.
import {
	CHAT_PREFIXES,
	type SettingAccess,
} from "@hype/contracts/player-setting-types";

export interface ChatPrefix {
	/** Numbers this player may not pick now. */
	locked: readonly (number | string)[];
	value: number;
}

export interface PrefixOption {
	disabled?: boolean;
	label: string;
	note?: string;
	value: string;
}

const LOCK_NOTES: Record<SettingAccess, string> = {
	admin: "Admins only",
	everyone: "Not available",
	mod: "Staff only",
	plus: "Needs Titan+",
	root: "Developers only",
};

/**
 * Same rule as the website's settings: locked choices say why, and one the
 * player still has to earn (a guild tag, a season rank) is left out until they
 * have it, unless it is the saved one.
 */
export const prefixOptions = ({ locked, value }: ChatPrefix): PrefixOption[] =>
	CHAT_PREFIXES.filter(
		(option) =>
			!(option.needs && locked.includes(option.value)) || option.value === value
	).map((option) => ({
		label: option.label,
		value: String(option.value),
		...(locked.includes(option.value)
			? {
					disabled: true,
					note: option.needs
						? "You have none now"
						: LOCK_NOTES[option.access ?? "everyone"],
				}
			: {}),
	}));
