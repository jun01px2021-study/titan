// Halloween spells (#1681): TF2's own cosmetic spells as single-use
// consumables. `store.consume` of an `Item_Spell…` function stores the spell as
// the player's (PlayerSpell, one row per kind) in the transaction that removes
// the unit; the player section `spells` lists what is on, and
// titan-consumables shows it.
//
// A spell is on until the player's session ends: until the player has been on
// none of our servers for longer than SPELL_SESSION_GRACE_SECONDS. That is
// read from the GamePresence rows since the use, so a death, a map change, a
// server switch, a crash and a reconnect all keep it, and nothing has to be
// written when the player leaves. An ended row is ignored and overwritten by
// the next use of that kind.
import {
	CheatCodeLockModel,
	GamePresenceModel,
	type PlayerSpell,
	PlayerSpellModel,
} from "@hype/db";
import {
	SPELL_SESSION_GRACE_SECONDS,
	type SpellsSection,
	spellOf,
} from "@hype/game-contract";

import type { EventCtx, SectionLoadCtx } from "../core/registry";
import type { ClientSession, ObjectId } from "../core/types";

interface Owner {
	steamId: string;
	userId: ObjectId;
}
type SpellRow = Pick<
	PlayerSpell,
	"eventId" | "function" | "kind" | "previous" | "usedAt"
>;

export interface PresenceSpan {
	endedAt?: Date | null;
	startedAt: Date;
}

const GRACE_MS = SPELL_SESSION_GRACE_SECONDS * 1000;

/**
 * Is the session the spell was used in still running? `spans` are the
 * player's connections (any server, any order): it runs while no gap between
 * them, nor the one up to now, is longer than the grace time.
 */
export function spellSessionRuns(
	usedAt: Date,
	spans: readonly PresenceSpan[],
	now: Date
): boolean {
	let until = usedAt.getTime();
	const sorted = [...spans].sort(
		(a, b) => a.startedAt.getTime() - b.startedAt.getTime()
	);
	for (const span of sorted) {
		if (span.startedAt.getTime() - until > GRACE_MS) {
			return false;
		}
		until = Math.max(until, (span.endedAt ?? now).getTime());
	}
	return now.getTime() - until <= GRACE_MS;
}

/** The player's spells that are still on (presence is read only when there are any). */
async function runningSpells(
	owner: Owner,
	now: Date,
	session: ClientSession | null
): Promise<SpellRow[]> {
	const rows = await PlayerSpellModel.find(
		{ userId: owner.userId },
		{ eventId: 1, function: 1, kind: 1, previous: 1, usedAt: 1 }
	)
		.session(session)
		.lean<SpellRow[]>();
	if (rows.length === 0) {
		return [];
	}
	const first = new Date(Math.min(...rows.map((r) => r.usedAt.getTime())));
	const spans = await GamePresenceModel.find(
		{
			steamId: owner.steamId,
			$or: [{ endedAt: null }, { endedAt: { $gte: first } }],
		},
		{ endedAt: 1, startedAt: 1 }
	)
		.session(session)
		.lean<PresenceSpan[]>();
	return rows.filter((r) =>
		spellSessionRuns(
			r.usedAt,
			spans.filter((s) => !s.endedAt || s.endedAt >= r.usedAt),
			now
		)
	);
}

/**
 * Put `spell` on for the player's session. Called before the unit is removed:
 * SPELL_ACTIVE (this one is on already) and SPELL_REPLACE (another of its kind
 * is on and the player did not agree to replace it) leave the item unspent.
 */
export async function castSpell(
	ctx: EventCtx,
	owner: Owner,
	fn: string,
	replace: boolean
): Promise<void> {
	const spell = spellOf(fn);
	if (!spell) {
		return; // another consumable
	}
	// Two uses at once (also from two servers) write the same row: one retries
	// and then sees the other's spell.
	await CheatCodeLockModel.updateOne(
		{ key: `spells:${String(owner.userId)}` },
		{ $inc: { n: 1 } },
		{ session: ctx.session, upsert: true }
	);
	const running = await runningSpells(owner, ctx.receivedAt, ctx.session);
	const current = running.find((r) => r.kind === spell.kind);
	if (current?.function === spell.function) {
		ctx.reject(
			"SPELL_ACTIVE",
			`${spell.name} is already on. The item was not consumed.`
		);
	}
	if (current && !replace) {
		const name = spellOf(current.function)?.name ?? "Another spell";
		ctx.reject(
			"SPELL_REPLACE",
			`${name} is on. Use the item again to replace it. The item was not consumed.`
		);
	}
	await PlayerSpellModel.updateOne(
		{ kind: spell.kind, userId: owner.userId },
		{
			$set: {
				eventId: ctx.eventId,
				function: spell.function,
				previous: current
					? {
							eventId: current.eventId,
							function: current.function,
							usedAt: current.usedAt,
						}
					: null,
				serverId: ctx.server._id,
				steamId: owner.steamId,
				usedAt: ctx.receivedAt,
			},
		},
		{ session: ctx.session, upsert: true }
	);
	ctx.touch(owner.steamId, "spells");
}

/**
 * The use `consumeEventId` is refunded: its spell ends and the one it had
 * replaced comes back.
 */
export async function uncastSpell(
	ctx: EventCtx,
	owner: Owner,
	consumeEventId: string
): Promise<void> {
	const { userId } = owner;
	const row = await PlayerSpellModel.findOne(
		{ eventId: consumeEventId, userId },
		{ previous: 1 }
	)
		.session(ctx.session)
		.lean<Pick<PlayerSpell, "previous"> & { _id: ObjectId }>();
	if (!row) {
		// Replaced since then: a refund of the newer spell must not bring it back.
		await PlayerSpellModel.updateOne(
			{ "previous.eventId": consumeEventId, userId },
			{ $set: { previous: null } },
			{ session: ctx.session }
		);
		return;
	}
	if (row.previous) {
		const { eventId, function: fn, usedAt } = row.previous;
		await PlayerSpellModel.updateOne(
			{ _id: row._id },
			{ $set: { eventId, function: fn, previous: null, usedAt } },
			{ session: ctx.session }
		);
	} else {
		await PlayerSpellModel.deleteOne(
			{ _id: row._id },
			{ session: ctx.session }
		);
	}
	ctx.touch(owner.steamId, "spells");
}

/** Player section `spells`: the spells that are on, one per kind, sorted. */
export async function spellsSection({
	steamId,
	userId,
}: Pick<SectionLoadCtx, "steamId" | "userId">): Promise<SpellsSection> {
	if (!userId) {
		return { items: [] };
	}
	const running = await runningSpells({ steamId, userId }, new Date(), null);
	const items: SpellsSection["items"] = [];
	for (const row of running) {
		// A row of a spell the catalogue no longer has is skipped.
		const spell = spellOf(row.function);
		if (spell) {
			items.push({ function: spell.function, kind: spell.kind });
		}
	}
	return {
		items: items.sort((a, b) => a.function.localeCompare(b.function)),
	};
}
