// Every condition a player or robot can be put in (#1618), by the game's own
// name and number. One line each in the JSON file:
// `number | group | label | means | words`.

import data from "./conditions.json";
import { parts } from "./line";
import type { SearchText } from "./search";

export interface ConditionInfo {
	/** The icon and colour family, as the attributes have. */
	group: string;
	label: string;
	means: string;
	/** The game's name, "TF_COND_CRITBOOSTED". */
	name: string;
	number: number;
	words: string;
}

export const CONDITIONS: readonly ConditionInfo[] = Object.entries(data).map(
	([name, line]) => {
		const [number, group = "", label = "", means = "", words = ""] =
			parts(line);
		return { group, label, means, name, number: Number(number), words };
	}
);

const BY_NUMBER = new Map(CONDITIONS.map((info) => [info.number, info]));
const BY_NAME = new Map(CONDITIONS.map((info) => [info.name, info]));

/** The condition with this number or name, as a mission writes it. */
export function conditionInfo(value: string): ConditionInfo | null {
	const text = value.trim();
	return (
		BY_NAME.get(text.toUpperCase()) ??
		(text === "" ? null : (BY_NUMBER.get(Number(text)) ?? null))
	);
}

/** What the search reads of a condition: its number counts as a name. */
export const conditionText = (info: ConditionInfo): SearchText => ({
	...info,
	words: `${info.number} ${info.words}`,
});
