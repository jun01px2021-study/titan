import type { MerchantId } from "@hype/contracts/merchants";
import type { MercSpec } from "@hype/tf-stage";

/**
 * Each merchant's class and team, for the picture he is until he is loaded.
 * Written out here because merchants.json, with every line he can say, is not
 * in a page's first load (merchants.tsx); the test holds the two together.
 */
export const MERCHANT_STILLS = {
	broker: { cls: "spy", team: "red" },
	handler: { cls: "sniper", team: "red" },
	quartermaster: { cls: "engineer", team: "red" },
	vaultkeeper: { cls: "heavy", team: "red" },
} as const satisfies Record<MerchantId, Pick<MercSpec, "cls" | "team">>;
