// What /inventory and /wallet show (routes/discord-game.ts): the asker's own
// items and balances. The bot shows both to the asker alone.
import { WALLET_CURRENCIES } from "@hype/contracts/ledger";
import { z } from "zod";

const notLinked = z.object({ status: z.literal("not_linked") });

export const inventoryViewSchema = z.discriminatedUnion("status", [
	z.object({
		/** Copies a game, a giveaway, the lottery or a mystery box holds. */
		held: z.number().int(),
		/** The most valuable items, copies of one item counted together, at most 5. */
		top: z
			.array(
				z.object({
					count: z.number().int(),
					/** "Level 42 Title, Unusual Effect: Sunbeams" of the only copy. */
					detail: z.string().nullable(),
					image: z.string().nullable(),
					name: z.string(),
					/** Shop price of one copy in cents; 0: none. */
					price: z.number(),
					quality: z.string(),
				})
			)
			.max(5),
		/** Items in all. */
		total: z.number().int(),
		/** Shop value of every item in cents. */
		valueCents: z.number(),
		steamId: z.string(),
		status: z.literal("ok"),
	}),
	notLinked,
]);
export type InventoryView = z.infer<typeof inventoryViewSchema>;

export const walletViewSchema = z.discriminatedUnion("status", [
	z.object({
		status: z.literal("ok"),
		/** credits in cents; gems and luckycoins whole. */
		wallets: z.array(
			z.object({
				balance: z.number(),
				/** Net change of the last 24 hours. */
				change24h: z.number(),
				currency: z.enum(WALLET_CURRENCIES),
			})
		),
	}),
	notLinked,
]);
export type WalletView = z.infer<typeof walletViewSchema>;
