// The in-game casino gate (game-contract domains/casino-arcade.ts; CEO,
// 12 Dec 2026): the website's casino rule (lib/age-gate.ts `arcadeGate`) for
// the game servers. The private `arcade` section is `{ adult, enabled }`:
// - `enabled`: always true on a server that runs the casino; kept for plugins
//   built before #1377 (the `arcade` kill switch is gone), remove later;
// - `adult`: the linked account's stored answer is 18 or older. Accounts a
//   game server created have no answer, so they are refused until the player
//   confirms on titan.tf.
// The section's rev rises for the player when the answer changes (rev watch
// on `user.ageBracket`), so connected servers refetch within a long-poll
// instead of the 10 min revalidation.
// A server without the `casino` capability (community, or a public dev row
// that runs as community) can run no casino event, so it gets the fixed body
// `ARCADE_OFF_SERVER` ({ adult: false, enabled: false }): the plugin hides the
// casino there. Before (13 Dec 2026) such a server got no section at all and
// the plugin, failing closed, told every player, adults included, to confirm
// they are 18+. The body says nothing about the player.
import { isAdult } from "@hype/contracts/age";
import { UserModel } from "@hype/db";
import { type ArcadeSection, ArcadeSectionSchema } from "@hype/game-contract";

import { registerRevWatch, registerSnapshotSection } from "../core/registry";
import { hasCapability } from "../core/trust";
import type { GameServerCtx, ObjectId } from "../core/types";

const str = (v: unknown): string | undefined =>
	v === null || v === undefined ? undefined : String(v);

/** What a server without the `casino` capability gets: the casino is hidden there. */
export const ARCADE_OFF_SERVER: ArcadeSection = Object.freeze({
	adult: false,
	enabled: false,
});

/** The fixed `arcade` body for `server`, or undefined when it loads per player. */
export const arcadeFixedFor = (
	server: GameServerCtx
): ArcadeSection | undefined =>
	hasCapability(server, "casino") ? undefined : ARCADE_OFF_SERVER;

/** The `arcade` section of a player (no linked user: not an adult). */
export async function arcadeSection(
	userId: ObjectId | null
): Promise<ArcadeSection> {
	const user = userId
		? await UserModel.findById(userId)
				.select({ ageBracket: 1 })
				.lean<{ ageBracket?: unknown }>()
		: null;
	// `enabled`: always true; kept for plugins built before #1377, remove later.
	return { adult: isAdult(user?.ageBracket ?? null), enabled: true };
}

/** Register the section and the answer's rev watch. */
export function registerArcadeGate(): void {
	registerSnapshotSection("arcade", {
		fixedFor: arcadeFixedFor,
		load: ({ userId }) => arcadeSection(userId),
		schema: ArcadeSectionSchema,
	});
	registerRevWatch({
		collection: "user",
		fields: ["ageBracket"],
		keyOf: (doc) => ({ steamId: str(doc.steamId), userId: str(doc._id) }),
		sections: ["arcade"],
	});
}
