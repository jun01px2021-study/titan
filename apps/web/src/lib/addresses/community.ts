import { UPDATE_TYPE_PATHS } from "@hype/contracts/updates-limits";

import { type AddressRule, pageByKey } from "./rule";

/** Old addresses (#1637) of news, votes, the workshop, events and titles. */
export const COMMUNITY_ADDRESSES: readonly AddressRule[] = [
	pageByKey("/updates", "type", UPDATE_TYPE_PATHS),
];
