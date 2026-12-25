import {
	adoptedPetsMoved,
	moveAdoptedPets,
} from "../services/inventory/pets/adopted";
import { defineJob } from "./types";

const LOOK_BACK_MS = 2 * 24 * 60 * 60_000;

/**
 * A pet picked before pets were items can still arrive from the cookie of a
 * game server the player had not joined for long (#2012). They get it as an
 * item too, once. Idle until `pets:move-adopted --write` has moved everyone.
 */
export const adoptedPetsJob = defineJob({
	name: "adopted-pets",
	async run(ctx) {
		if (!(await adoptedPetsMoved())) {
			return { idle: true };
		}
		const report = await moveAdoptedPets({
			playedSince: new Date(ctx.startedAt.getTime() - LOOK_BACK_MS),
			signal: ctx.signal,
		});
		if (report.given > 0 || report.errors > 0) {
			ctx.log("moved adopted pets to items", { ...report });
		}
		if (report.errors > 0) {
			await ctx.alert(
				"adopted-pets",
				`${report.errors} adopted pets could not be given as items`
			);
		}
		return report;
	},
	schedule: "*/10 * * * *",
});
