// The Hunt (#387), every minute: hides the next card, frees a card a server
// lost, and posts the winner. Does nothing while no hunt runs; a missed or
// repeated run changes nothing twice.
import { announceWin } from "../services/hunt/notices";
import { tendHunt } from "../services/hunt/place";
import { defineJob } from "./types";

export const huntJob = defineJob({
	name: "hunt",
	async run(ctx) {
		const stats = await tendHunt();
		if (stats.closed + stats.hidden + stats.returned > 0) {
			ctx.log("moved the cards of The Hunt", { ...stats });
		}
		const won = await announceWin();
		return { ...stats, won };
	},
	runOnStart: true,
	schedule: "* * * * *",
	timeoutMs: 55_000,
});
