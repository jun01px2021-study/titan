// Built-in weddings (#764): titan-chat's `!marry` (social.propose),
// `!proposals` (social.accept / social.decline), `!revoke`
// (social.cancelProposal), `!divorce` (social.divorce) and the `couple:*`
// counters (score and seconds together). The writers live in
// services/chat/weddings.ts.
import {
	socialAccept,
	socialCancelProposal,
	socialDecline,
	socialDivorce,
	socialPropose,
	type WeddingOutcome,
} from "@hype/game-contract";

import {
	acceptProposal,
	addCoupleProgress,
	cancelProposal,
	declineProposal,
	divorce,
	proposeMarriage,
	type WeddingPlayer,
	weddingPlayer,
} from "../../chat/weddings";
import {
	type CounterEntryInput,
	type EventCtx,
	registerCounterPrefix,
	registerEvent,
} from "../core/registry";

/**
 * Only official servers write `Marriage` and `MarriageProposal`: any token
 * holder can start a session for any player (ARCHITECTURE §9.2), so a
 * community or dev token could otherwise marry or divorce arbitrary players
 * or push a couple to the top of the public leaderboard.
 */
export const syncsMarriages = (ctx: { server: { trust: string } }): boolean =>
	ctx.server.trust === "official";

/** The acting player as a wedding partner. */
export const actorOf = (ctx: EventCtx): WeddingPlayer => ({
	name: ctx.profile?.name ?? "",
	steamId: ctx.steamId as string,
	userId: ctx.userId,
});

const result = (outcome: WeddingOutcome) => ({ outcome });

/** The other player of a wedding event, or a rejection when unknown or the actor. */
async function partnerOf(
	ctx: EventCtx,
	steamId: string
): Promise<WeddingPlayer> {
	if (steamId === ctx.steamId) {
		return ctx.reject("INVALID_PAYLOAD", "Cannot marry yourself");
	}
	const partner = await weddingPlayer(steamId, ctx.session);
	return partner ?? ctx.reject("NOT_PRESENT", "Partner unknown");
}

async function handleCouple(
	ctx: EventCtx,
	entries: CounterEntryInput[]
): Promise<{ ignored?: string[] }> {
	const add = { score: 0, seconds: 0 };
	const ignored: string[] = [];
	for (const e of entries) {
		const key = e.parts.join(":");
		if (key === "score" || key === "seconds") {
			add[key] += e.delta;
		} else {
			ignored.push(e.key);
		}
	}
	if (!syncsMarriages(ctx)) {
		return { ignored: entries.map((e) => e.key) };
	}
	const updated = await addCoupleProgress(
		ctx.steamId as string,
		add,
		ctx.session
	);
	return updated ? { ignored } : { ignored: entries.map((e) => e.key) };
}

export function registerWeddings(): void {
	registerEvent(socialPropose, async (ctx, payload, session) => {
		const partner = await partnerOf(ctx, payload.partnerSteamId);
		if (!syncsMarriages(ctx)) {
			return result("unofficial");
		}
		return result(
			await proposeMarriage({
				at: ctx.occurredAt,
				partner,
				proposer: actorOf(ctx),
				server: ctx.server.name,
				session,
			})
		);
	});

	registerEvent(socialAccept, async (ctx, payload, session) => {
		const proposer = await partnerOf(ctx, payload.partnerSteamId);
		if (!syncsMarriages(ctx)) {
			return result("unofficial");
		}
		return result(
			await acceptProposal({
				accepter: actorOf(ctx),
				at: ctx.occurredAt,
				proposer,
				server: ctx.server.name,
				session,
			})
		);
	});

	registerEvent(socialDecline, async (ctx, payload, session) =>
		syncsMarriages(ctx)
			? result(
					await declineProposal(
						ctx.steamId as string,
						payload.partnerSteamId,
						session
					)
				)
			: result("unofficial")
	);

	registerEvent(socialCancelProposal, async (ctx, _payload, session) =>
		syncsMarriages(ctx)
			? result(await cancelProposal(ctx.steamId as string, session))
			: result("unofficial")
	);

	registerEvent(socialDivorce, (ctx, _payload, session) =>
		syncsMarriages(ctx)
			? divorce({
					at: ctx.occurredAt,
					player: actorOf(ctx),
					server: ctx.server.name,
					session,
				})
			: Promise.resolve({ removed: false })
	);

	registerCounterPrefix("couple", handleCouple);
}
