"use client";

import {
	type QueryKey,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

/**
 * Sends a vote or a decision, then shows where the case stands now. The API
 * answers with the case itself; the lists and the console's counts refetch.
 */
export function useStaffAnswer<Body, Detail>({
	detailKey,
	done,
	path,
	refresh,
}: {
	detailKey: QueryKey;
	/** What the toast says. */
	done: (next: Detail) => string;
	path: string;
	/** What else shows this case: its list, and the pages linked to it. */
	refresh: readonly QueryKey[];
}) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const refetch = (keys: readonly QueryKey[]) => {
		for (const queryKey of keys) {
			queryClient.invalidateQueries({ queryKey });
		}
	};
	return useMutation({
		mutationFn: (body: Body) =>
			api.post<Detail>(path, body, { idempotencyKey: attempt.keyFor(body) }),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			// It may have changed or closed since the page was read.
			refetch([detailKey, ...refresh]);
		},
		onSuccess: (next) => {
			attempt.reset();
			queryClient.setQueryData(detailKey, next);
			refetch([...refresh, STAFF_QUEUES_KEY]);
			toast.success(done(next));
		},
	});
}
