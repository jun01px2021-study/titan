// Automatic exchange of gems for credits (#243): the players' own rules that
// are due, every five minutes (services/commerce/auto-exchange-run.ts).
import { runAutoExchanges } from "../services/commerce/auto-exchange-run";
import { defineJob } from "./types";

export const autoExchange = defineJob({
	name: "commerce-auto-exchange",
	async run(ctx) {
		const { errors, ...totals } = await runAutoExchanges(
			new Date(),
			ctx.signal
		);
		ctx.log("automatic gem exchanges", { ...totals, errors: errors.length });
		if (errors.length > 0) {
			await ctx.alert(
				"auto-exchange-failed",
				`${errors.length} automatic gem exchanges failed and are tried again`,
				{ errors: errors.slice(0, 5) }
			);
		}
		return { ...totals, errors: errors.length };
	},
	schedule: "*/5 * * * *",
});
