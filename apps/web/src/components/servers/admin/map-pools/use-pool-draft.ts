"use client";

import type { MapPool, MapPoolCatalog } from "@hype/contracts/staff-map-pools";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ApiError, api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	draftChanges,
	draftOf,
	draftProblem,
	type PoolDraft,
} from "./pool-draft";
import { POOLS_API, poolQuery, useKeepPool } from "./pool-queries";

/**
 * The edit of one pool. `pool` is the newest saved version known to the page:
 * without unsaved changes the editor follows it; with unsaved changes they
 * stay, and `outdated` says somebody else saved in between.
 */
export function usePoolDraft(
	pool: MapPool,
	missions: MapPoolCatalog["missions"]
) {
	const keep = useKeepPool();
	const queryClient = useQueryClient();
	const [base, setBase] = useState(pool);
	const [draft, setDraft] = useState<PoolDraft>(() => draftOf(pool));
	const [refused, setRefused] = useState(false);
	const changes = draftChanges(draft, draftOf(base));
	const changed = Object.keys(changes) as (keyof PoolDraft)[];
	const dirty = changed.length > 0;

	const load = (next: MapPool) => {
		setBase(next);
		setDraft(draftOf(next));
		setRefused(false);
	};
	if (pool.revision > base.revision && !dirty) {
		load(pool);
	}

	const save = useMutation({
		mutationFn: () =>
			api.patch<MapPool>(`${POOLS_API}/${base.id}`, {
				...changes,
				revision: base.revision,
			}),
		onError: (error) => {
			if (error instanceof ApiError && error.code === "POOL_CHANGED") {
				setRefused(true);
				// So that Discard loads the newer version.
				queryClient.invalidateQueries({
					queryKey: poolQuery(base.id).queryKey,
				});
				return;
			}
			toast.error(errorMessage(error, "Could not save the pool"));
		},
		onSuccess: (saved) => {
			load(saved);
			keep(saved);
			toast.success(`Saved ${saved.name}`);
		},
	});

	return {
		changed,
		dirty,
		discard: () => load(pool),
		draft,
		/** Replace the editor's content: after a restore. */
		load,
		outdated: refused || (dirty && pool.revision > base.revision),
		problem: dirty ? draftProblem(draft, missions, draftOf(base)) : null,
		save,
		setDraft: (patch: Partial<PoolDraft>) =>
			setDraft((old) => ({ ...old, ...patch })),
	};
}

export type PoolDraftState = ReturnType<typeof usePoolDraft>;
