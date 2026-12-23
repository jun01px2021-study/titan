// Work package: tradebot — what the bot can offer now, for the withdraw page.
// Mounted by ./tradebot.ts, behind the bot's signed auth.
import { botStockReportSchema } from "@hype/contracts/bot-exchange";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, validate } from "../lib/http";
import { describe } from "../lib/route-meta";
import { recordBotStock } from "../services/commerce/item-stock";

export const botStockRoutes = new Hono<AppEnv>();

botStockRoutes.post(
	"/",
	describe({
		response: z.object({ recorded: z.literal(true) }),
		summary: "Report every item the bot can offer now",
		tags: ["tradebot"],
	}),
	validate("json", botStockReportSchema),
	async (c) => {
		await recordBotStock(c.req.valid("json").items);
		return c.json({ recorded: true as const });
	}
);
