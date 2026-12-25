"use client";

// Data of /admin/mission-submissions (titantf/titan#1490): the endless list by
// status, one submission, the places a mission can go, and what staff do with it.
import {
	MISSION_SUBMISSIONS_ADMIN_PATH,
	type MissionApproveBody,
	type MissionPoolDecision,
	type MissionReasonBody,
	type MissionSubmissionDetail,
	type MissionSubmissionPage,
	type MissionSubmissionResult,
	type MissionTestBody,
} from "@hype/contracts/mission-submissions";
import type { MissionTargetRow } from "@hype/contracts/staff-mission-pools";
import {
	keepPreviousData,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { WORKSHOP_REVIEWS_KEY } from "@/components/admin/workshop-reviews/review-bits";
import { toastError } from "@/components/commerce/use-api-error";
import { nextPageParam, uniqueItems } from "@/components/site/infinite-list";
import { ApiError, api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import type { PoolResult } from "./submission-text";

/** The list, each submission and the places they can go. */
export const MISSION_SUBMISSIONS_KEY = [
	"admin",
	"mission-submissions",
] as const;
/** Its Workshop page shows the same status. */
const WORKSHOP_KEY = ["workshop"] as const;
const oneKey = (id: string) => [...MISSION_SUBMISSIONS_KEY, "one", id] as const;

/** Pending ones come oldest first, the others newest first. */
export function useSubmissionList(result: MissionSubmissionResult) {
	const query = useInfiniteQuery({
		getNextPageParam: (last: MissionSubmissionPage) => nextPageParam(last),
		// nextPageParam reads cursor and numbered pages; this list sends cursors.
		initialPageParam: undefined as string | number | undefined,
		// The rows stay while the status changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<MissionSubmissionPage>(MISSION_SUBMISSIONS_ADMIN_PATH, {
				cursor: pageParam,
				result,
			}),
		queryKey: [...MISSION_SUBMISSIONS_KEY, "list", result],
	});
	return {
		items: uniqueItems(query.data?.pages, (row) => row.id),
		pending: query.data?.pages[0]?.pending,
		query,
	};
}

/** One submission; `initial` is the copy a page loaded on the server. */
export const useSubmission = (
	id: string,
	initial?: MissionSubmissionDetail,
	enabled = true
) =>
	useQuery({
		enabled,
		initialData: initial,
		queryFn: () =>
			api.get<MissionSubmissionDetail>(
				`${MISSION_SUBMISSIONS_ADMIN_PATH}/${id}`
			),
		queryKey: oneKey(id),
	});

/** Every place a mission pool can play, with the pool it has now. */
export const useMissionTargets = (enabled: boolean) =>
	useQuery({
		enabled,
		queryFn: async () => {
			const { items } = await api.get<{ items: MissionTargetRow[] }>(
				"/api/servers/admin/mission-pools/targets"
			);
			return items;
		},
		queryKey: [...MISSION_SUBMISSIONS_KEY, "targets"],
	});

/** After a refusal somebody else decided, or a newer version came: show it. */
function useRefusal() {
	const client = useQueryClient();
	return async (error: unknown) => {
		toastError(error);
		if (error instanceof ApiError && error.status < 500) {
			await Promise.all([
				client.invalidateQueries({ queryKey: MISSION_SUBMISSIONS_KEY }),
				client.invalidateQueries({ queryKey: WORKSHOP_KEY }),
				client.invalidateQueries({ queryKey: WORKSHOP_REVIEWS_KEY }),
			]);
		}
	};
}

/** One decision: the page shows the answer, the lists and counts reload. */
function useDecision<B, O>(
	id: string,
	action: "changes" | "test",
	detailOf: (out: O) => MissionSubmissionDetail,
	onDone: (out: O) => void
) {
	const client = useQueryClient();
	const refused = useRefusal();
	return useMutation({
		mutationFn: (body: B) =>
			api.post<O>(`${MISSION_SUBMISSIONS_ADMIN_PATH}/${id}/${action}`, body),
		onError: refused,
		onSuccess: async (out) => {
			await client.cancelQueries({ queryKey: oneKey(id) });
			client.setQueryData(oneKey(id), detailOf(out));
			onDone(out);
			await Promise.all([
				client.invalidateQueries({ queryKey: WORKSHOP_KEY }),
				client.invalidateQueries({
					queryKey: [...MISSION_SUBMISSIONS_KEY, "list"],
				}),
				client.invalidateQueries({
					queryKey: [...MISSION_SUBMISSIONS_KEY, "targets"],
				}),
				client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY }),
				// Asking for changes ends the staff vote.
				client.invalidateQueries({ queryKey: WORKSHOP_REVIEWS_KEY }),
			]);
		},
	});
}

const submissionOf = (out: MissionPoolDecision) => out.submission;
const itself = (out: MissionSubmissionDetail) => out;

/** Where it plays once the staff vote accepts it. Clears the votes so far. */
export function usePropose(id: string, onDone: () => void) {
	const client = useQueryClient();
	const refused = useRefusal();
	return useMutation({
		mutationFn: (body: MissionApproveBody) =>
			api.put<{ reviewId: string }>(
				`${MISSION_SUBMISSIONS_ADMIN_PATH}/${id}/proposal`,
				body
			),
		onError: refused,
		onSuccess: async () => {
			toast.success("Saved. Staff vote on it now.");
			onDone();
			await Promise.all([
				client.invalidateQueries({ queryKey: oneKey(id) }),
				client.invalidateQueries({ queryKey: WORKSHOP_KEY }),
				client.invalidateQueries({ queryKey: WORKSHOP_REVIEWS_KEY }),
				client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY }),
			]);
		},
	});
}

export const useTest = (id: string, onDone: (result: PoolResult) => void) =>
	useDecision<MissionTestBody, MissionPoolDecision>(
		id,
		"test",
		submissionOf,
		(out) => {
			toast.success("Saved to the server's mission pool for a test.");
			onDone(out);
		}
	);

export const useAskChanges = (id: string, onDone: () => void) =>
	useDecision<MissionReasonBody, MissionSubmissionDetail>(
		id,
		"changes",
		itself,
		() => {
			toast.success("Sent back. The maker gets your message.");
			onDone();
		}
	);
