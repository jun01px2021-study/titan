"use client";

import type {
	BulkJob,
	BulkJobList,
	BulkJobStart,
} from "@hype/contracts/bulk-jobs";
import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { api, errorMessage } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { BULK_JOBS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";
import { isRunning } from "./bulk-model";
import { holdBulkJob, releaseBulkJob } from "./bulk-store";
import { stillRunning } from "./bulk-words";

const LIST_KEY = [...BULK_JOBS_KEY, "list"] as const;
/** While a job runs and the live stream is down. */
const RUNNING_POLL_MS = 2000;

const readList = () => api.get<BulkJobList>("/api/bulk-jobs");

export const bulkJobKey = (id: string) =>
	[...BULK_JOBS_KEY, "job", id] as const;
export const bulkDropsKey = (id: string) =>
	[...BULK_JOBS_KEY, "drops", id] as const;

/** The viewer's running jobs and the results they have not looked at. */
export function useBulkJobs() {
	return useQuery({
		queryFn: readList,
		queryKey: LIST_KEY,
		refetchInterval: livePoll<BulkJobList>((data) =>
			data?.jobs.some(isRunning) ? RUNNING_POLL_MS : false
		),
		// A job started on the phone shows when the player is back here.
		refetchOnWindowFocus: true,
		retry: false,
	});
}

const readAgain = (client: QueryClient) =>
	client.invalidateQueries({ queryKey: LIST_KEY }).catch(() => undefined);

/** Changes the list on the page at once; the server's answer follows. */
function editList(client: QueryClient, edit: (jobs: BulkJob[]) => BulkJob[]) {
	client.setQueryData<BulkJobList>(LIST_KEY, (list) => ({
		jobs: edit(list?.jobs ?? []),
	}));
}

/**
 * Starts a job on its kind's own route. The key is made once per press: a
 * press again after a timeout sends the same one, so the server answers the
 * same job instead of starting a second.
 */
export function useBulkStart<
	TRequest extends { key: string },
	TStart extends BulkJobStart = BulkJobStart,
>(path: string) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return async (body: Omit<TRequest, "key">): Promise<TStart> => {
		const key = attempt.keyFor(body);
		let start: TStart;
		try {
			start = await api.post<TStart>(
				path,
				{ ...body, key },
				{ idempotencyKey: key }
			);
		} catch (error) {
			attempt.settle(error);
			throw error;
		}
		attempt.reset();
		editList(queryClient, (jobs) => [
			start.job,
			...jobs.filter(({ id }) => id !== start.job.id),
		]);
		readAgain(queryClient);
		// The same press again may find its job done: the toast offers its result.
		if (!start.started && isRunning(start.job)) {
			toast.info(stillRunning(start.job.kind));
		}
		return start;
	};
}

/**
 * The player looked at a result: it leaves the toast at once. When the server
 * does not hear of it, the toast offers the result again.
 */
export function useMarkSeen() {
	const queryClient = useQueryClient();
	return useCallback(
		(id: string) => {
			holdBulkJob(id);
			editList(queryClient, (jobs) => jobs.filter((job) => job.id !== id));
			api.post(`/api/bulk-jobs/${id}/seen`).catch(() => {
				releaseBulkJob(id);
				readAgain(queryClient);
			});
		},
		[queryClient]
	);
}

/** Stops a job after the group it is on. */
export function useStopBulkJob() {
	const queryClient = useQueryClient();
	return useCallback(
		(id: string) => {
			editList(queryClient, (jobs) =>
				jobs.map((job) => (job.id === id ? { ...job, stopping: true } : job))
			);
			api
				.post(`/api/bulk-jobs/${id}/stop`)
				.catch((error) => {
					toast.error("Could not stop it", {
						description: errorMessage(error),
					});
				})
				.finally(() => readAgain(queryClient));
		},
		[queryClient]
	);
}
