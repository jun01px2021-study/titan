// What copies with the shop rule of repeat set crates (#2038) can give.
import { RED_PACKET_FUNCTION } from "@hype/contracts/lunar-new-year";

import type { HoldCopy } from "../market/item-hold";

/** Items that are credits, not something to use, trade or list. */
const CREDIT_FUNCTIONS = ["Item_Refund", RED_PACKET_FUNCTION];

/** The drop pool `filter` for what comes out of `from`. */
export const poolOf = (
	filter: Record<string, unknown>,
	from: Pick<HoldCopy, "noResale">
): Record<string, unknown> =>
	from.noResale
		? { $and: [filter, { function: { $nin: CREDIT_FUNCTIONS } }] }
		: filter;
