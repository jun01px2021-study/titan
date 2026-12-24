import {
	LEGEND_BOARD_SORTS,
	LEGEND_SORT_ORDERS,
	type LegendBoardSort,
	type LegendSortOrder,
} from "@hype/contracts/legends-stats";

/** The boss stats' tabs. */
export const BOSS_VIEWS = ["players", "breakdown", "time"] as const;
export type BossView = (typeof BOSS_VIEWS)[number];

/** Search params the boss stats keep their state in (Back and Forward). */
export const BOSS_PARAMS = {
	order: "bossOrder",
	slot: "boss",
	sort: "bossSort",
	view: "bossView",
} as const;

export interface BossState {
	order: LegendSortOrder;
	/** The open legend, or null while the stats are closed. */
	slot: number | null;
	sort: LegendBoardSort;
	view: BossView;
}

interface ParamsLike {
	get: (name: string) => string | null;
}

function pick<T extends string>(
	value: string | null,
	options: readonly T[],
	fallback: T
): T {
	return options.find((option) => option === value) ?? fallback;
}

function whole(value: string | null, min: number, max: number): number | null {
	const n = Number(value);
	return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** The boss stats' state from the page's search params (pure). */
export function readBossState(params: ParamsLike, slots: number): BossState {
	return {
		order: pick(params.get(BOSS_PARAMS.order), LEGEND_SORT_ORDERS, "desc"),
		slot: whole(params.get(BOSS_PARAMS.slot), 1, slots),
		sort: pick(params.get(BOSS_PARAMS.sort), LEGEND_BOARD_SORTS, "damage"),
		view: pick(params.get(BOSS_PARAMS.view), BOSS_VIEWS, "players"),
	};
}

/**
 * The search string for `next` on top of `current`, leaving other params
 * alone and dropping defaults so a plain page keeps a plain URL (pure).
 */
export function bossSearch(current: string, next: BossState): string {
	const params = new URLSearchParams(current);
	for (const name of Object.values(BOSS_PARAMS)) {
		params.delete(name);
	}
	if (next.slot !== null) {
		params.set(BOSS_PARAMS.slot, String(next.slot));
		if (next.view !== "players") {
			params.set(BOSS_PARAMS.view, next.view);
		}
		if (next.sort !== "damage") {
			params.set(BOSS_PARAMS.sort, next.sort);
		}
		if (next.order !== "desc") {
			params.set(BOSS_PARAMS.order, next.order);
		}
	}
	const text = params.toString();
	return text ? `?${text}` : "";
}

/** True when every row of a breakdown is the "not known" row (pure). */
export function allUnknown(rows: readonly { key: string | null }[]): boolean {
	return rows.every((row) => row.key === null);
}
