import {
	type SponsoredSetting,
	type SponsoredSettingValue,
	sponsoredSettingProblem,
} from "@hype/contracts/sponsored-server-panel";

/** What was changed on the page and is not saved: null is the standard value. */
export type SettingsDraft = Record<string, string | null>;

/** A value in words: "on", "30 minutes". */
export function settingText(setting: SponsoredSetting, value: string): string {
	if (setting.kind === "number") {
		return `${value} ${setting.unit}`;
	}
	return value === "0" ? "off" : "on";
}

/** "Standard (30 minutes)"; only "Standard" when the game's own value counts. */
export const standardText = (
	setting: SponsoredSetting,
	standard: string | null
): string =>
	standard === null
		? "Standard"
		: `Standard (${settingText(setting, standard)})`;

/** The changed settings, and whether all of them can be saved. */
export function changedSettings(
	saved: readonly SponsoredSettingValue[],
	draft: SettingsDraft
): { ok: boolean; values: { name: string; value: string | null }[] } {
	const values = saved.flatMap(({ name, own }) => {
		const value = draft[name];
		return value === undefined || value === own ? [] : [{ name, value }];
	});
	return {
		ok: values.every(
			({ name, value }) =>
				value === null || sponsoredSettingProblem(name, value) === null
		),
		values,
	};
}
