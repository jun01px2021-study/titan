"use client";

import type { ServerConfig } from "@hype/contracts/staff-server-configs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ApiError, api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	type ConfigDraft,
	draftChanges,
	draftOf,
	draftProblem,
} from "./config-draft";
import { CONFIGS_API, configQuery, useKeepConfig } from "./config-queries";

/**
 * The edit of one config. `config` is the newest saved version known to the
 * page: without unsaved changes the editor follows it; with unsaved changes
 * they stay, and `outdated` says somebody else saved in between.
 */
export function useConfigDraft(config: ServerConfig) {
	const keep = useKeepConfig();
	const queryClient = useQueryClient();
	const [base, setBase] = useState(config);
	const [draft, setDraft] = useState<ConfigDraft>(() => draftOf(config));
	const [refused, setRefused] = useState(false);
	const changes = draftChanges(draft, draftOf(base));
	const changed = Object.keys(changes) as (keyof ConfigDraft)[];
	const dirty = changed.length > 0;

	const load = (next: ServerConfig) => {
		setBase(next);
		setDraft(draftOf(next));
		setRefused(false);
	};
	if (config.revision > base.revision && !dirty) {
		load(config);
	}

	const save = useMutation({
		mutationFn: () =>
			api.patch<ServerConfig>(`${CONFIGS_API}/${base.key}`, {
				...changes,
				revision: base.revision,
			}),
		onError: (error) => {
			if (error instanceof ApiError && error.code === "CONFIG_CHANGED") {
				setRefused(true);
				// So that Discard loads the newer version.
				queryClient.invalidateQueries({
					queryKey: configQuery(base.key).queryKey,
				});
				return;
			}
			toast.error(errorMessage(error, "Could not save the changes"));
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
		discard: () => load(config),
		draft,
		/** Change the draft with a pure edit from ./config-draft. */
		edit: (change: (old: ConfigDraft) => ConfigDraft) => setDraft(change),
		/** Replace the editor's content: after a restore. */
		load,
		outdated: refused || (dirty && config.revision > base.revision),
		problem: dirty ? draftProblem(draft, base.kind) : null,
		save,
	};
}

export type ConfigDraftState = ReturnType<typeof useConfigDraft>;
