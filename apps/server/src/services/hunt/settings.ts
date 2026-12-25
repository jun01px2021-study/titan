// What the hunts do by themselves (#2027): one settings row. Staff change it
// on /admin/hunts; the defaults apply until then, with both switches off.
import type { HuntRunView } from "@hype/contracts/hunt";
import { HUNT_RUN_DEFAULTS, type HuntSettings } from "@hype/contracts/hunt-run";
import {
	HUNT_SETTINGS_KEY,
	HuntSettingsModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { DAY_MS } from "../game/players-chat/util";
import { rewriteCardText } from "./cards";
import {
	type HuntDoc,
	type Id,
	iso,
	itemsById,
	lastEnded,
	runningHunt,
} from "./hunts";
import { checkPrize } from "./prizes";

type Session = mongoose.ClientSession;

export interface HuntSettingsDoc extends Omit<HuntSettings, "queue"> {
	/** Staff know that no prize was left after this hunt. */
	emptyAfter: number | null;
	queue: Id[];
}

export async function huntSettings(
	session?: Session
): Promise<HuntSettingsDoc> {
	const row = await HuntSettingsModel.findOne(
		{ key: HUNT_SETTINGS_KEY },
		null,
		{ session }
	).lean<Partial<HuntSettingsDoc>>();
	const base = HUNT_RUN_DEFAULTS;
	return {
		auto: row?.auto ?? base.auto,
		emptyAfter: row?.emptyAfter ?? null,
		lengthDays: row?.lengthDays ?? base.lengthDays,
		newHolderHours: row?.newHolderHours ?? base.newHolderHours,
		queue: row?.queue ?? [],
		restDays: row?.restDays ?? base.restDays,
		returnDays: row?.returnDays ?? base.returnDays,
		returns: row?.returns ?? base.returns,
		warnDays: row?.warnDays ?? base.warnDays,
	};
}

/** Days without play until a card goes back; null when none does. */
export const returnDaysOf = (settings: HuntSettingsDoc): number | null =>
	settings.returns ? settings.returnDays : null;

/** When the hunt after `last` may start: at once when there was none. */
export const nextStartAt = (
	settings: Pick<HuntSettingsDoc, "restDays">,
	last: HuntDoc | null,
	now: Date
): Date =>
	last?.endedAt
		? new Date(last.endedAt.getTime() + settings.restDays * DAY_MS)
		: now;

/** The hunt that starts next by itself; null when none does. */
export async function nextHunt(
	settings: HuntSettingsDoc,
	now: Date
): Promise<{ at: Date; prizeItemId: Id } | null> {
	const [prizeItemId] = settings.queue;
	if (!(settings.auto && prizeItemId) || (await runningHunt())) {
		return null;
	}
	return { at: nextStartAt(settings, await lastEnded(), now), prizeItemId };
}

/** The settings as the staff page shows them. */
export async function huntRun(now: Date = new Date()): Promise<HuntRunView> {
	const { emptyAfter: _, queue, ...rest } = await huntSettings();
	const [items, next] = await Promise.all([
		itemsById(queue),
		nextHunt({ ...rest, emptyAfter: null, queue }, now),
	]);
	return {
		...rest,
		nextAt: iso(next?.at),
		queue: queue.flatMap((id) => items.get(String(id)) ?? []),
	};
}

const NAMES = [
	"auto",
	"lengthDays",
	"newHolderHours",
	"restDays",
	"returnDays",
	"returns",
	"warnDays",
] as const satisfies readonly (keyof HuntSettings)[];

async function queueText(ids: readonly Id[], session: Session) {
	const rows = await StoreItemModel.find(
		{ _id: { $in: ids } },
		{ name: 1 },
		{ session }
	).lean<{ _id: Id; name: string }[]>();
	const names = ids.map(
		(id) => rows.find((row) => row._id.equals(id))?.name ?? String(id)
	);
	return `prizes: ${names.join(", ") || "none"}`;
}

/** `PUT /api/admin/hunts/settings`. */
export async function saveHuntSettings(
	actor: StaffActor,
	input: HuntSettings
): Promise<void> {
	const { queue: wanted, ...next } = input;
	const queue = [...new Set(wanted.map((id) => id.toLowerCase()))].map(
		(id) => new mongoose.Types.ObjectId(id)
	);
	await withTransaction(async (session) => {
		const before = await huntSettings(session);
		const had = new Set(before.queue.map(String));
		for (const id of queue) {
			// One that stays may have become unfit; the start looks again.
			if (!had.has(String(id))) {
				// biome-ignore lint/performance/noAwaitInLoops: one session, twenty at most
				await checkPrize(id, 0, session);
			}
		}
		const changes: string[] = NAMES.filter(
			(name) => before[name] !== next[name]
		).map((name) => `${name} ${before[name]} -> ${next[name]}`);
		if (before.queue.map(String).join() !== queue.map(String).join()) {
			changes.push(await queueText(queue, session));
		}
		if (changes.length === 0) {
			return;
		}
		await HuntSettingsModel.updateOne(
			{ key: HUNT_SETTINGS_KEY },
			{ $set: { ...next, queue, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed what The Hunt does by itself (${changes.join("; ")})`,
			{ session }
		);
	});
	// The cards of the running hunt say the rule in their text.
	const hunt = await runningHunt();
	if (hunt) {
		await rewriteCardText(hunt.number, next.returns ? next.returnDays : null);
	}
}
