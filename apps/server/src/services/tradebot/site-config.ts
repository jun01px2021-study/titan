// What the site shows about the trade bot (GET /api/tradebot/config): prices,
// rates, whether the bot is there, and whether staff paused new orders.
import { isFlagEnabled } from "../core/flags";
import { botStatus } from "./bot-status";
import { publicConfig, type TradebotConfig } from "./config";
import { botRates } from "./products";

export async function siteConfig(config: TradebotConfig) {
	const [bot, takesOrders, exchange] = await Promise.all([
		config.enabled
			? botStatus(config)
			: { offersOff: "off" as const, online: false },
		isFlagEnabled("botOrders"),
		botRates(),
	]);
	return {
		...publicConfig(config, bot.online, bot.offersOff),
		exchange,
		/** Staff paused new orders. Apart from `botOnline`: open orders go on. */
		ordersPaused: config.enabled && !takesOrders,
	};
}
