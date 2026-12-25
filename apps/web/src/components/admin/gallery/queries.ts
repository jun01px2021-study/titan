"use client";

import { GALLERY_SUBMISSIONS_PATH } from "@hype/contracts/gallery-submissions";
import type {
	GalleryAcceptBody,
	GalleryAdminPage,
	GalleryBans,
	GalleryDecision,
	GalleryRejectBody,
} from "@hype/contracts/gallery-submissions-schemas";
import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { ApiError, api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const ADMIN = `${GALLERY_SUBMISSIONS_PATH}/admin`;
const KEY = ["admin", "gallery"] as const;

export type ScreenshotTab = "pending" | "accepted" | "rejected";

/** One tab of the queue: pending oldest first, decided ones newest first. */
export function useScreenshots(status: ScreenshotTab) {
	return useInfiniteQuery({
		getNextPageParam: (page: GalleryAdminPage) => page.nextCursor,
		initialPageParam: null as string | null,
		queryFn: ({ pageParam }) =>
			api.get<GalleryAdminPage>(ADMIN, {
				cursor: pageParam ?? undefined,
				status,
			}),
		queryKey: [...KEY, "list", status],
	});
}

export function useSubmitBans(enabled: boolean) {
	return useQuery({
		enabled,
		queryFn: () => api.get<GalleryBans>(`${ADMIN}/bans`),
		queryKey: [...KEY, "bans"],
	});
}

/** The lists, and the counts in the sidebar and on the console home. */
function useRefresh() {
	const queryClient = useQueryClient();
	return () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: KEY }),
			queryClient.invalidateQueries({ queryKey: STAFF_QUEUES_KEY }),
		]);
}

export type Decision =
	| { accept: GalleryAcceptBody; id: string }
	| { id: string; reject: GalleryRejectBody };

const acceptedText = ({ submission }: GalleryDecision) =>
	submission.place === "map"
		? "Accepted. It is in the map's gallery now."
		: "Accepted. It is on the wall now.";

/** Accept or reject. The player is told by the server. */
export function useDecide() {
	const refresh = useRefresh();
	return useMutation({
		mutationFn: (decision: Decision) =>
			"accept" in decision
				? api.post<GalleryDecision>(
						`${ADMIN}/${decision.id}/accept`,
						decision.accept
					)
				: api.post<GalleryDecision>(
						`${ADMIN}/${decision.id}/reject`,
						decision.reject
					),
		onError: (error) => {
			toast.error(errorMessage(error));
			// Another staff member was first, or the file is gone: read again.
			if (error instanceof ApiError && error.status < 500) {
				return refresh();
			}
		},
		onSuccess: async (answer, decision) => {
			// Waits for the list, so the next picture is there with the answer.
			await refresh();
			toast.success(
				"accept" in decision
					? acceptedText(answer)
					: "Not accepted. The player is told why."
			);
		},
	});
}

/** Take an accepted picture off the wall or out of its map's gallery. */
export function useTakeDown() {
	const refresh = useRefresh();
	return useMutation({
		mutationFn: (id: string) =>
			api.post<GalleryDecision>(`${ADMIN}/${id}/take-down`),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async ({ submission }) => {
			await refresh();
			toast.success(
				submission.place === "map"
					? "Taken out of the map's gallery."
					: "Taken off the wall."
			);
		},
	});
}

/** Stop a player from sending in screenshots, or let them again. */
export function useSubmitBan() {
	const refresh = useRefresh();
	return useMutation({
		mutationFn: ({
			reason,
			userId,
		}: {
			reason: string | null;
			userId: string;
		}) =>
			reason === null
				? api.delete(`${ADMIN}/bans/${userId}`)
				: api.put(`${ADMIN}/bans/${userId}`, { reason }),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async (_, { reason }) => {
			await refresh();
			toast.success(
				reason === null
					? "They can send in screenshots and videos again."
					: "They can't send in screenshots or videos anymore."
			);
		},
	});
}
