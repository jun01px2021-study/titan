"use client";

import {
	BLOG_DRAFTS_STAFF_PATH,
	BLOG_WRITERS_PATH,
	type BlogDraftStaffStatus,
} from "@hype/contracts/blog-drafts";
import type {
	BlogDraftPublished,
	BlogWriter,
	BlogWriterList,
	StaffBlogDraft,
	StaffBlogDraftPage,
	StaffBlogDraftRow,
} from "@hype/contracts/blog-drafts-schemas";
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

const KEY = ["admin", "writers"] as const;

/** One tab: waiting posts oldest first, decided ones newest first. */
export function useWriterPosts(status: BlogDraftStaffStatus) {
	return useInfiniteQuery({
		getNextPageParam: (page: StaffBlogDraftPage) => page.nextCursor,
		initialPageParam: null as string | null,
		queryFn: ({ pageParam }) =>
			api.get<StaffBlogDraftPage>(BLOG_DRAFTS_STAFF_PATH, {
				cursor: pageParam ?? undefined,
				status,
			}),
		queryKey: [...KEY, "list", status],
	});
}

/** The text of a waiting post. A post that was sent again is read again. */
export function useWriterPost({ id, submittedAt }: StaffBlogDraftRow) {
	return useQuery({
		queryFn: () => api.get<StaffBlogDraft>(`${BLOG_DRAFTS_STAFF_PATH}/${id}`),
		queryKey: [...KEY, "post", id, submittedAt],
	});
}

export function useWriters() {
	return useQuery({
		queryFn: () => api.get<BlogWriterList>(BLOG_WRITERS_PATH),
		queryKey: [...KEY, "people"],
	});
}

/** The lists, and the counts in the sidebar and on the console home. */
function useRefresh() {
	const queryClient = useQueryClient();
	return () => {
		queryClient.invalidateQueries({ queryKey: KEY });
		queryClient.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
	};
}

/** Someone else was first, or the writer took the post back: read again. */
function useRefused() {
	const refresh = useRefresh();
	return (error: unknown) => {
		toast.error(errorMessage(error));
		if (error instanceof ApiError && error.status < 500) {
			refresh();
		}
	};
}

/** Publish or turn down with a reason. The server tells the writer. */
export function useDecidePost() {
	const queryClient = useQueryClient();
	const refresh = useRefresh();
	const onError = useRefused();
	return useMutation({
		mutationFn: async ({
			post: { id, submittedAt },
			reason,
		}: {
			post: StaffBlogDraft;
			/** Null publishes it. */
			reason: string | null;
		}) => {
			if (reason === null) {
				await api.post<BlogDraftPublished>(
					`${BLOG_DRAFTS_STAFF_PATH}/${id}/publish`,
					{ submittedAt }
				);
				return;
			}
			await api.post(`${BLOG_DRAFTS_STAFF_PATH}/${id}/reject`, {
				reason,
				submittedAt,
			});
		},
		onError,
		onSuccess: (_, { post, reason }) => {
			changeLists<StaffBlogDraftRow>(
				queryClient,
				[...KEY, "list", "review"],
				(row) => row.id === post.id,
				() => null
			);
			refresh();
			toast.success(
				reason === null
					? "Published. It is on the blog now."
					: "Not published. The writer is told why."
			);
		},
	});
}

/** Give a player the writer role, or take it away. */
export function useSetWriter() {
	const queryClient = useQueryClient();
	const refresh = useRefresh();
	const onError = useRefused();
	return useMutation({
		mutationFn: ({ userId, writer }: { userId: string; writer: boolean }) =>
			writer
				? api.put(`${BLOG_WRITERS_PATH}/${userId}`)
				: api.delete(`${BLOG_WRITERS_PATH}/${userId}`),
		onError,
		onSuccess: (_, { userId, writer }) => {
			if (!writer) {
				changeLists<BlogWriter>(
					queryClient,
					[...KEY, "people"],
					(row) => row.user.id === userId,
					() => null
				);
			}
			refresh();
			toast.success(
				writer ? "They can write blog posts now." : "They are not a writer now."
			);
		},
	});
}
