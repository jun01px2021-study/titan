// Which mission pool a template plays is stored with the pool: its places. So
// a change here saves the places of one pool. Pure, with a test.
import type { MissionPoolSummary } from "@hype/contracts/staff-mission-pools";

type Pool = Pick<
	MissionPoolSummary,
	"forAll" | "id" | "serverIds" | "templateIds"
>;

/**
 * The pool to save, with all its places, so that the template plays `poolId`
 * (null: none); null when it does already. The server takes a template off the
 * pool it had, so one save is enough.
 */
export function missionPoolChange(
	pools: readonly Pool[],
	templateId: string,
	poolId: string | null
): {
	places: { forAll: boolean; serverIds: string[]; templateIds: string[] };
	poolId: string;
} | null {
	const now = pools.find((pool) => pool.templateIds.includes(templateId));
	if ((now?.id ?? null) === poolId) {
		return null;
	}
	const next = poolId ? pools.find((p) => p.id === poolId) : now;
	if (!next) {
		return null;
	}
	const { forAll, serverIds, templateIds } = next;
	return {
		places: {
			forAll,
			serverIds,
			templateIds: poolId
				? [...templateIds, templateId]
				: templateIds.filter((id) => id !== templateId),
		},
		poolId: next.id,
	};
}
