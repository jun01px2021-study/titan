"use client";

import type { StaffContentRow } from "@hype/contracts/staff-content";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { changeLists } from "@/lib/instant-save";
import { toast } from "@/lib/toast";

import { fail } from "../content/parts";
import type { RowAction } from "./post-row";
import { KIND_NOUN } from "./words";

export const POSTS_KEY = ["admin", "posts"] as const;
export const STAFF_CONTENT_API = "/api/social/staff/content";

/**
 * Remove or restore one post, comment or profile comment with a reason: the
 * posts manager and the page of a report about it. `onChanged` gets the
 * fresh row.
 */
export function useContentAction(onChanged?: (row: StaffContentRow) => void) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: {
			action: RowAction;
			reason: string;
			row: Pick<StaffContentRow, "id" | "kind">;
		}) =>
			api.post<StaffContentRow>(
				`${STAFF_CONTENT_API}/${input.row.kind}/${input.row.id}/${input.action}`,
				{ reason: input.reason }
			),
		onError: (e, input) =>
			fail(`Could not ${input.action} the ${KIND_NOUN[input.row.kind]}`)(e),
		onSuccess: (updated, input) => {
			const what = KIND_NOUN[updated.kind];
			toast.success(
				input.action === "remove"
					? `Removed the ${what}. It is hidden for everyone.`
					: `Restored the ${what}. It is back on the site.`
			);
			onChanged?.(updated);
			// The row as the server answered it, before the lists reload.
			changeLists<StaffContentRow>(
				queryClient,
				POSTS_KEY,
				(row) => row.id === updated.id && row.kind === updated.kind,
				() => updated
			);
			queryClient.invalidateQueries({ queryKey: POSTS_KEY });
		},
	});
}
