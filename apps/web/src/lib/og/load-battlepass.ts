/**
 * The battle pass a share card shows, read without a session. Null when the
 * address is malformed or the API has no such pass (a pass that is switched
 * off is not served).
 */
import type { BattlepassDetail } from "@hype/contracts/progression";

import { BATTLEPASS_SLUG_RE, battlepassCard } from "./battlepass-model";
import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { CARD_CACHE } from "./theme";

export async function loadBattlepass(
	slug: string | undefined
): Promise<DetailCardModel | null> {
	if (!(slug && BATTLEPASS_SLUG_RE.test(slug))) {
		return null;
	}
	const detail = await cardRead<BattlepassDetail>(
		`/api/progression/battlepass/${slug}`,
		CARD_CACHE.battlepass
	);
	return detail ? battlepassCard(detail) : null;
}
