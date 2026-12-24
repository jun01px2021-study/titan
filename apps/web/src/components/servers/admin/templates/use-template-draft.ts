"use client";

import type { ServerTemplate } from "@hype/contracts/staff-server-templates";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ApiError, api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	draftChanges,
	draftOf,
	draftProblem,
	type TemplateDraft,
} from "./template-draft";
import {
	TEMPLATES_API,
	templateQuery,
	useKeepTemplate,
} from "./template-queries";

/**
 * The edit of one template. `template` is the newest saved version known to
 * the page: without unsaved changes the editor follows it; with unsaved
 * changes they stay, and `outdated` says somebody else saved in between.
 */
export function useTemplateDraft(template: ServerTemplate) {
	const keep = useKeepTemplate();
	const queryClient = useQueryClient();
	const [base, setBase] = useState(template);
	const [draft, setDraft] = useState<TemplateDraft>(() => draftOf(template));
	const [refused, setRefused] = useState(false);
	const changes = draftChanges(draft, draftOf(base));
	const changed = Object.keys(changes) as (keyof TemplateDraft)[];
	const dirty = changed.length > 0;

	const load = (next: ServerTemplate) => {
		setBase(next);
		setDraft(draftOf(next));
		setRefused(false);
	};
	if (template.revision > base.revision && !dirty) {
		load(template);
	}

	const save = useMutation({
		mutationFn: () =>
			api.patch<ServerTemplate>(`${TEMPLATES_API}/${base.id}`, {
				...changes,
				revision: base.revision,
			}),
		onError: (error) => {
			if (error instanceof ApiError && error.code === "TEMPLATE_CHANGED") {
				setRefused(true);
				// So that Discard loads the newer version.
				queryClient.invalidateQueries({
					queryKey: templateQuery(base.id).queryKey,
				});
				return;
			}
			toast.error(errorMessage(error, "Could not save the template"));
		},
		onSuccess: (saved) => {
			load(saved);
			keep(saved);
			toast.success(`Saved ${saved.name}, version ${saved.revision}`);
		},
	});

	return {
		changed,
		dirty,
		discard: () => load(template),
		draft,
		/** Replace the editor's content: after a restore. */
		load,
		outdated: refused || (dirty && template.revision > base.revision),
		problem: dirty ? draftProblem(draft) : null,
		save,
		setDraft: (patch: Partial<TemplateDraft>) =>
			setDraft((old) => ({ ...old, ...patch })),
	};
}

export type TemplateDraftState = ReturnType<typeof useTemplateDraft>;
