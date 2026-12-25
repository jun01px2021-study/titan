// The Maniac numbers form of /admin/progression/maniacs without the form: its
// fields, and what was typed as settings (#779).
import {
	MANIAC_LIMITS,
	type ManiacNumber,
	type ManiacSettings,
} from "@hype/contracts/maniac";

export interface ManiacField {
	hint: string;
	label: string;
	name: ManiacNumber;
}

/** In the order they decide: which days, how much, how many. */
export const MANIAC_FIELDS: readonly ManiacField[] = [
	{
		hint: "Days of play that count, up to yesterday.",
		label: "Days",
		name: "windowDays",
	},
	{
		hint: "Active minutes needed for each of those days that was counted.",
		label: "Minutes a day",
		name: "minMinutesPerDay",
	},
	{
		hint: "The most players one title goes to.",
		label: "Top players",
		name: "topPlayers",
	},
	{
		hint: "With fewer players over the minimum, nobody gets the title.",
		label: "Fewest holders",
		name: "minHolders",
	},
	{
		hint: "Days a holder keeps the title after they last qualified.",
		label: "Days of grace",
		name: "graceDays",
	},
];

export type ManiacTyped = Record<ManiacNumber, string>;

/** The saved numbers as the text of the inputs. */
export const typedOf = (settings: ManiacSettings): ManiacTyped => ({
	graceDays: String(settings.graceDays),
	minHolders: String(settings.minHolders),
	minMinutesPerDay: String(settings.minMinutesPerDay),
	topPlayers: String(settings.topPlayers),
	windowDays: String(settings.windowDays),
});

/** What was typed, or null while a field is empty or out of its range. */
export function settingsOf(
	typed: ManiacTyped,
	enabled: boolean
): ManiacSettings | null {
	const numbers: Record<ManiacNumber, number> = {
		graceDays: Number(typed.graceDays),
		minHolders: Number(typed.minHolders),
		minMinutesPerDay: Number(typed.minMinutesPerDay),
		topPlayers: Number(typed.topPlayers),
		windowDays: Number(typed.windowDays),
	};
	const valid = MANIAC_FIELDS.every(({ name }) => {
		const { max, min } = MANIAC_LIMITS[name];
		const value = numbers[name];
		return (
			typed[name].trim() !== "" &&
			Number.isInteger(value) &&
			value >= min &&
			value <= max
		);
	});
	return valid ? { ...numbers, enabled } : null;
}

/** "45 min", "10 h", "10.5 h". */
export const activeTime = (minutes: number): string =>
	minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`;
