// Shared by the items suites (items*.test.ts): items, owners and joined
// players. Test-only; never imported by the app.
import {
	InventoryItemModel,
	type mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import type { EventResult } from "@hype/game-contract";

import type { SimServer } from "../testing/sim";

/* --------------------------------- helpers --------------------------------- */

export type Oid = mongoose.Types.ObjectId;

export const profileOf = (steamId: string) =>
	ProfileModel.findOne({ steamId }).lean();

export async function joined(sim: SimServer, ...steamIds: string[]) {
	for (const id of steamIds) {
		sim.connect(id);
	}
	await sim.flush();
}

let legacyCounter = 5000;

export async function storeItem(fields: {
	function?: string;
	legacyId?: number;
	loadoutSlot?: number;
	name: string;
	price?: number;
	quality?: string;
	type: string;
}) {
	legacyCounter += 1;
	return await StoreItemModel.create({
		function: "",
		legacyId: legacyCounter,
		price: 0,
		quality: "Rare",
		...fields,
	});
}

export async function give(
	steamId: string,
	itemId: Oid,
	opts: { favourite?: boolean } = {}
) {
	const p = await profileOf(steamId);
	const row = await InventoryItemModel.create({
		favourite: opts.favourite ?? false,
		itemId,
		steamId,
		userId: p?.userId,
	});
	return String(row._id);
}

/** Emit one event and flush; returns the event's result. */
export async function run(
	sim: SimServer,
	type: string,
	steamId: string,
	payload: Record<string, unknown>,
	options: { immediate?: boolean; occurredAt?: number } = {}
): Promise<EventResult | undefined> {
	const row = sim.emit(type, steamId, payload, options);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

export function resultsOf(
	sim: SimServer,
	responses: { body: { results: EventResult[] } | null }[],
	seq: number
) {
	const id = sim.eventId(seq);
	return responses.map((r) => r.body?.results.find((x) => x.id === id));
}

export interface Snap {
	body: Record<string, unknown> | null;
}

export const sectionOf = (snap: Snap, name: string): unknown =>
	(snap.body?.sections as Record<string, unknown> | undefined)?.[name];
