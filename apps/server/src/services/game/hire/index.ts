// Game domain: hire (players hire each other as targets on the Idle server,
// plugin titan-hire, #1758). Same rules as the website (services/hire), run
// inside the event transaction: the event id is the idempotency key, a changed
// gem balance goes back as the hot value `wallet.gems`, and time is the
// server's (`receivedAt`), never the plugin's clock. The read endpoint lives in
// routes/game/domains/hire.ts.
import type { HireJobView } from "@hype/contracts/hire";
import {
	type HireGameJob,
	type HireServerState,
	hireAnswer,
	hireAsk,
	hireClock,
	hireEnd,
	hireOffer,
	hireOfferClose,
} from "@hype/game-contract";

import { answerJob, askForJob } from "../../hire/deal";
import { closeOffer, saveOffer } from "../../hire/offers";
import { hireOnServer } from "../../hire/read";
import type { HireCtx, JobRow } from "../../hire/types";
import { oneJobView } from "../../hire/view";
import { endJob, tickJob } from "../../hire/work";
import { actor } from "../casino/common";
import { playPaysNothing } from "../core/idle-server";
import { type EventCtx, registerEvent } from "../core/registry";
import type { GameServerCtx } from "../core/types";

/** Jobs exist on official idle servers only. */
export const hiresHere = (
	server: Pick<GameServerCtx, "tags" | "trust">
): boolean => server.trust === "official" && playPaysNothing(server);

function hireCtx(ctx: EventCtx): HireCtx {
	if (!hiresHere(ctx.server)) {
		return ctx.reject("HIRE_NOT_HERE", "Hiring is only on the Idle server.");
	}
	return {
		gems: (steamId, gems) => ctx.hot(steamId, "wallet.gems", gems),
		now: ctx.receivedAt,
		session: ctx.session,
	};
}

const secondsTo = (iso: string | null, now: Date): number =>
	iso ? Math.max(0, Math.ceil((Date.parse(iso) - now.getTime()) / 1000)) : 0;

/** Times as seconds from now: the game server's clock may be off. */
export function toGameJob(job: HireJobView, now: Date): HireGameJob {
	return {
		answerIn: job.status === "asked" ? secondsTo(job.answerBy, now) : 0,
		askerSteamId: job.askerSteamId,
		endedWhy: job.endedWhy ?? "",
		feeGems: job.feeGems,
		feePercent: job.feePercent,
		hirerName: job.hirer.name,
		hirerSteamId: job.hirer.steamId,
		id: job.id,
		minutes: job.minutes,
		paidGems: job.paidGems,
		pricePerMinute: job.pricePerMinute,
		refundedGems: job.refundedGems,
		status: job.status,
		targetName: job.target.name,
		targetSteamId: job.target.steamId,
		totalGems: job.totalGems,
		waitIn: secondsTo(job.waitUntil, now),
		waitWhy: job.waitWhy ?? "",
		workedSeconds: job.workedSeconds,
	};
}

const answered = async (job: JobRow, now: Date) => ({
	job: toGameJob(await oneJobView(job), now),
});

/** `GET /hire` of the game API. */
export async function hireServerState(
	server: Pick<GameServerCtx, "_id" | "tags" | "trust">,
	now = new Date()
): Promise<HireServerState> {
	if (!hiresHere(server)) {
		return { feePercent: 0, jobs: [], offers: [] };
	}
	const { feePercent, jobs, offers } = await hireOnServer(server._id, now);
	return {
		feePercent,
		jobs: jobs.map((job) => toGameJob(job, now)),
		offers: offers.map(({ online: _, player, ...offer }) => ({
			...offer,
			name: player.name,
			steamId: player.steamId,
		})),
	};
}

let registered = false;

/** Register the hire domain's handlers. */
export function register(): void {
	if (registered) {
		return;
	}
	registered = true;

	registerEvent(hireOffer, async (ctx, p) => {
		const offer = await saveOffer(actor(ctx).userId, p, hireCtx(ctx));
		return { offerId: String(offer._id) };
	});

	registerEvent(hireOfferClose, async (ctx) => {
		await closeOffer(actor(ctx).userId, hireCtx(ctx));
		return {};
	});

	registerEvent(hireAsk, async (ctx, { sameAddress, ...input }) => {
		const job = await askForJob(actor(ctx).userId, input, {
			...hireCtx(ctx),
			sameAddress,
		});
		return await answered(job, ctx.receivedAt);
	});

	registerEvent(hireAnswer, async (ctx, { accept, jobId, sameAddress }) => {
		const job = await answerJob(actor(ctx).userId, jobId, accept, {
			...hireCtx(ctx),
			sameAddress,
		});
		return await answered(job, ctx.receivedAt);
	});

	registerEvent(hireEnd, async (ctx, { jobId, worked }) => {
		const job = await endJob(actor(ctx).userId, jobId, {
			...hireCtx(ctx),
			worked,
		});
		return await answered(job, ctx.receivedAt);
	});

	registerEvent(hireClock, async (ctx, { jobId, state, worked }) => {
		const job = await tickJob(
			jobId,
			ctx.server._id,
			{ stopped: state === "run" ? null : state, worked },
			hireCtx(ctx)
		);
		return await answered(job, ctx.receivedAt);
	});
}
