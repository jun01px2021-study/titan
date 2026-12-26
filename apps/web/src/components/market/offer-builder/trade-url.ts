import { plainEnglish, type Translate } from "@/i18n/translate";
import type { PartnerCheck } from "../types";

/** The two parts of a player's Titan trade URL. */
export interface TradeUrlParts {
	partner: string;
	secret: string;
}

/** Longer than any the site makes. */
const PARTNER_MAX = 32;
const SECRET_MAX = 64;

/** Reads a pasted trade URL; null when it is not one. */
export function parseTradeUrl(text: string): TradeUrlParts | null {
	let query: URLSearchParams;
	try {
		query = new URL(text.trim(), "https://titan.tf").searchParams;
	} catch {
		return null;
	}
	const partner = query.get("partner") ?? "";
	const secret = query.get("secret") ?? "";
	const fits =
		partner !== "" &&
		secret !== "" &&
		partner.length <= PARTNER_MAX &&
		secret.length <= SECRET_MAX;
	return fits ? { partner, secret } : null;
}

/** Why no offer can be sent to this player, or null when one can. */
export function partnerProblem(
	check: {
		partner: Pick<PartnerCheck["partner"], "name">;
		status: PartnerCheck["status"];
	},
	t: Translate = plainEnglish
): string | null {
	switch (check.status) {
		case "self":
			return t("This is your own trade URL. You cannot trade with yourself.");
		case "mismatch":
			return t(
				"This trade URL no longer works. Ask the player for their current one."
			);
		case "closed":
			return t("{name} isn't taking trade offers from you.", {
				name: check.partner.name,
			});
		case "private":
			return t("{name}'s inventory is set to private.", {
				name: check.partner.name,
			});
		default:
			return null;
	}
}
