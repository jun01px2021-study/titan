/** Reward ticket defaults without zod, for client bundles (`./reward-tickets` re-exports them). */

/** Defaults until staff save the settings (admin, Economy > Tickets). */
export const REWARD_TICKET_DEFAULTS = {
	perReport: 1,
	perWorkshop: 3,
	redeemCost: 10,
	redeemDays: 7,
} as const;
