// Whose choice of "Show other players' flair" counts (#668): the one on the
// player's account or the one of this launcher (account-flair.ts).
import type { PlayerSettingsResponse } from "@hype/contracts/player-settings";

/** What the account says; null when the player never chose. */
export function flairOf({
	saved,
	values,
}: Pick<PlayerSettingsResponse, "saved"> & {
	values: Pick<PlayerSettingsResponse["values"], "othersFlair">;
}): boolean | null {
	return saved.includes("othersFlair") || !values.othersFlair
		? values.othersFlair
		: null;
}

/**
 * What to do with the account's choice. A choice on the account counts; one
 * made only in this launcher, before it followed the account or signed out,
 * goes there when the player never chose.
 */
export function meetFlair(
	account: boolean | null,
	pickedHere: boolean
): "follow" | "save" {
	return account === null && pickedHere ? "save" : "follow";
}
