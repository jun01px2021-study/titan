/**
 * The map, workshop page or blueprint a share card shows, read without a
 * session. Null when the address is malformed, the API has no such record, or
 * a visitor should not see it (the models decide that).
 */
import type { Blueprints } from "@hype/contracts/blueprints";
import type { MapDetail } from "@hype/contracts/maps";
import { MAP_NAME_RE } from "@hype/contracts/maps-limits";
import type { PlayerContractDetail } from "@hype/contracts/player-contracts";
import type { WorkshopDetail } from "@hype/contracts/workshop";
import type { CollectionDetail } from "@hype/contracts/workshop-social";

import { blueprintCard } from "./blueprint-model";
import { contractCard } from "./contract-model";
import type { DetailCardModel } from "./detail-card";
import { mapCard } from "./map-model";
import { cardRead } from "./read";
import { CARD_CACHE } from "./theme";
import { collectionCard, submissionCard } from "./workshop-model";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** One record by its 24-digit id, as a card. */
async function byId<T>(
	id: string | undefined,
	path: (id: string) => string,
	card: (record: T) => DetailCardModel | null
): Promise<DetailCardModel | null> {
	if (!(id && OBJECT_ID.test(id))) {
		return null;
	}
	const record = await cardRead<T>(path(id), CARD_CACHE.workshop);
	return record ? card(record) : null;
}

/** The map name of an address; null when it cannot be one. */
function mapName(segment: string | undefined): string | null {
	try {
		const name = decodeURIComponent(segment ?? "");
		return MAP_NAME_RE.test(name) ? name : null;
	} catch {
		return null;
	}
}

export async function loadMapCard(
	segment: string | undefined
): Promise<DetailCardModel | null> {
	const name = mapName(segment);
	if (!name) {
		return null;
	}
	const map = await cardRead<MapDetail>(
		`/api/maps/${encodeURIComponent(name)}`,
		CARD_CACHE.map
	);
	return map ? mapCard(map) : null;
}

/** `view=0`: drawing a card is not a view of the submission. */
export const loadSubmission = (id: string | undefined) =>
	byId<WorkshopDetail>(
		id,
		(known) => `/api/workshop/submissions/${known}?view=0`,
		submissionCard
	);

export const loadCollection = (id: string | undefined) =>
	byId<CollectionDetail>(
		id,
		(known) => `/api/workshop/collections/${known}`,
		collectionCard
	);

export const loadContract = (id: string | undefined) =>
	byId<PlayerContractDetail>(
		id,
		(known) => `/api/player-contracts/${known}`,
		contractCard
	);

/** Every recipe comes in one answer, so the cards share one read. */
export async function loadBlueprint(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!id) {
		return null;
	}
	const list = await cardRead<Blueprints>(
		"/api/blueprints",
		CARD_CACHE.catalogue
	);
	const blueprint = list?.blueprints.find((known) => known.id === id);
	return blueprint ? blueprintCard(blueprint) : null;
}
