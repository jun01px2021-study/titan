"use client";

import { GALLERY_SUBMISSIONS_PATH } from "@hype/contracts/gallery-submissions";
import type {
	GalleryAcceptBody,
	GalleryAdminPage,
	GalleryAdminSubmission,
	GalleryBan,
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
import { changeLists } from "@/lib/instant-save";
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

/** Take an answered picture out of its tab; the reload brings the rest. */
function useDrop(status: ScreenshotTab) {
	const queryClient = useQueryClient();
	return (id: string) =>
		changeLists<GalleryAdminSubmission>(
			queryClient,
			[...KEY, "list", status],
			(shot) => shot.id === id,
			() => null
		);
}

/** The lists, and the counts in the sidebar and on the console home. */
function useRefresh() {
	const queryClient = useQueryClient();
	return () => {
		queryClient.invalidateQueries({ queryKey: KEY });
		queryClient.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
	};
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
	const drop = useDrop("pending");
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
				refresh();
			}
		},
		onSuccess: (answer, decision) => {
			// The next picture is there with the answer, before the list reloads.
			drop(decision.id);
			refresh();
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
	const drop = useDrop("accepted");
	const refresh = useRefresh();
	return useMutation({
		mutationFn: (id: string) =>
			api.post<GalleryDecision>(`${ADMIN}/${id}/take-down`),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: ({ submission }, id) => {
			drop(id);
			refresh();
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
	const queryClient = useQueryClient();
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
		onSuccess: (_, { reason, userId }) => {
			if (reason === null) {
				changeLists<GalleryBan>(
					queryClient,
					[...KEY, "bans"],
					(ban) => ban.user.id === userId,
					() => null
				);
			}
			changeLists<GalleryAdminSubmission>(
				queryClient,
				[...KEY, "list"],
				({ uploader }) => uploader.id === userId,
				(shot) => ({
					...shot,
					uploader: { ...shot.uploader, banned: reason !== null },
				})
			);
			refresh();
			toast.success(
				reason === null
					? "They can send in screenshots and videos again."
					: "They can't send in screenshots or videos anymore."
			);
		},
	});
}
