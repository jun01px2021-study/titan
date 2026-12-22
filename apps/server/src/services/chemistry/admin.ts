// Staff read-only list of Chemistry Set runs (active, completed, abandoned).
import type {
	ChemistryAdminRow,
	ChemistryStatus,
} from "@hype/contracts/chemistry";
import type { ChemistryRarity } from "@hype/contracts/chemistry-rules";
import type { ChemistryRunSort } from "@hype/contracts/staff-list-options";
import {
	ChemistrySetProgressModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { searchWords } from "../core/list-search";
import { findRowsPage } from "../core/list-search-rows";
import { toItemDefView } from "../inventory/catalog";
import type { StoreItemDoc } from "../inventory/items";
import type { ProgressDoc } from "./views";

interface AdminRun extends ProgressDoc {
	abandonedAt?: Date | null;
	steamId?: string | null;
}

export interface AdminListQuery {
	limit: number;
	page: number;
	q: string;
	sort: ChemistryRunSort;
	status: ChemistryStatus | "all";
}

const ORDERS: Record<ChemistryRunSort, Record<string, 1 | -1>> = {
	added: { added: -1, _id: -1 },
	newest: { _id: -1 },
	oldest: { _id: 1 },
};

/**
 * One page of the runs, optionally of one status. `q` keeps the runs whose
 * rarity or player (name or SteamID) holds every word.
 */
export async function listRuns({
	limit,
	page,
	q,
	sort,
	status,
}: AdminListQuery) {
	const filter = status === "all" ? {} : { status };
	const [runs, total] = await findRowsPage<AdminRun>(
		ChemistrySetProgressModel,
		filter,
		searchWords(q),
		{ fields: ["rarity"], person: { by: "userId", field: "userId" } },
		{ limit, skip: (page - 1) * limit, sort: ORDERS[sort] }
	);
	const [defs, profiles] = await Promise.all([
		StoreItemModel.find({
			_id: { $in: [...new Set(runs.map((r) => String(r.targetItemId)))] },
		}).lean<StoreItemDoc[]>(),
		ProfileModel.find({
			userId: { $in: [...new Set(runs.map((r) => String(r.userId)))] },
		})
			.select({ name: 1, steamId: 1, userId: 1 })
			.lean(),
	]);
	const defById = new Map(defs.map((d) => [String(d._id), d]));
	const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
	const items: ChemistryAdminRow[] = [];
	for (const run of runs) {
		const target = defById.get(String(run.targetItemId));
		if (!target) {
			continue;
		}
		const profile = profileByUser.get(String(run.userId));
		items.push({
			added: run.added,
			endedAt: (run.completedAt ?? run.abandonedAt)?.toISOString() ?? null,
			id: String(run._id),
			needed: run.needed,
			player: {
				name: profile?.name ?? "Unknown player",
				steamId: profile?.steamId ?? run.steamId ?? "",
			},
			rarity: run.rarity as ChemistryRarity,
			startedAt: (run.startedAt ?? new Date(0)).toISOString(),
			status: run.status as ChemistryStatus,
			target: toItemDefView(target),
		});
	}
	return {
		items,
		limit,
		page,
		pages: Math.max(1, Math.ceil(total / limit)),
		total,
	};
}
