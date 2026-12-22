"use client";

import { Button } from "@hype/ui/components/button";
import { PlainInput } from "@hype/ui/components/plain-input";
import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import {
	preloadChunk,
	type TriggerElement,
	useLazyDialogState,
	useLazyDialogTrigger,
} from "@/components/core/lazy-dialog";
import { Num } from "@/components/core/num";
import { QueryView } from "@/components/site/query-state";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { CommentComposer } from "@/components/social/comment-composer";
import { ReplyRow } from "@/components/social/reply-row";
import { useMe } from "@/hooks/use-me";
import { ApiError, api } from "@/lib/api-client";
import { isTagEnd } from "@/lib/keys";
import { toast } from "@/lib/toast";
import type { ReasonDialogText } from "./reason-dialog-view";
import type { CommentItem, CommentPage } from "./types";

/** Layout only: a short thread, never shown. Empty avatars load no picture. */
const SAMPLE_COMMENTS: CommentItem[] = [0, 1, 2].map((n) => ({
	author: {
		avatar: "",
		id: `sample-${n}`,
		level: 24 + n,
		name: "Scoutmaster",
		nameColor: "",
		steamId: null,
	},
	createdAt: "2026-12-01T12:00:00.000Z",
	id: `sample-${n}`,
	messageHtml:
		"<p>Looks great. The second half could be a little shorter, but I would vote for it as it is.</p>",
}));

/** Human message for a failed API call. */
export function errorMessage(error: unknown): string {
	if (error instanceof ApiError) {
		if (error.code === "VALIDATION_ERROR") {
			const fields = (
				error.details as { fieldErrors?: Record<string, string[]> } | undefined
			)?.fieldErrors;
			const first = fields ? Object.entries(fields)[0] : undefined;
			if (first) {
				return `${first[0]}: ${first[1]?.[0] ?? "invalid"}`;
			}
		}
		return error.message;
	}
	return "Something went wrong";
}

/**
 * Discussion thread (oldest first, cursor paginated) with composer, for votes
 * and workshop submissions. `initial` is the server-rendered first page.
 */
export function CommentsSection({
	path,
	count,
	initial,
	onPosted,
}: {
	/** `/api/workshop/{votes|submissions}/:id/comments` (GET + POST). */
	path: string;
	/** Total comments (from the detail response). */
	count: number;
	initial?: CommentPage | null;
	onPosted: () => void;
}) {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const queryKey = ["workshop", "comments", path];
	const query = useInfiniteQuery({
		getNextPageParam: (last: CommentPage) => last.nextCursor ?? undefined,
		initialData: initial
			? { pageParams: [undefined], pages: [initial] }
			: undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<CommentPage>(path, { cursor: pageParam }),
		queryKey,
	});
	const post = useMutation({
		mutationFn: (message: string) => api.post(path, { message }),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: () => {
			toast.success("Your comment has been posted.");
			queryClient.invalidateQueries({ queryKey });
			onPosted();
		},
	});
	// biome-ignore lint/suspicious/noUnnecessaryConditions: data stays undefined until the first page loads when there is no server-rendered `initial`.
	const comments = query.data?.pages.flatMap((page) => page.items);
	return (
		<section className="space-y-4">
			<h2 className="font-medium text-sm">
				Discussion{" "}
				<span className="text-muted-foreground">
					(<Num value={count} />)
				</span>
			</h2>
			<QueryView
				data={comments}
				empty={
					<p className="text-muted-foreground text-sm">
						No comments yet. Start the discussion.
					</p>
				}
				error={query.error}
				errorTitle="Couldn't load comments"
				isEmpty={(items) => items.length === 0}
				label="Loading comments"
				loading={query.isPending}
				onRetry={() => query.refetch()}
				sample={SAMPLE_COMMENTS}
			>
				{(items) => (
					<ul className="space-y-1">
						{items.map((c) => (
							<ReplyRow
								author={c.author}
								createdAt={c.createdAt}
								html={c.messageHtml}
								id={c.id}
								key={c.id}
							/>
						))}
					</ul>
				)}
			</QueryView>
			{query.hasNextPage ? (
				<Button
					disabled={query.isFetchingNextPage}
					onClick={() => query.fetchNextPage()}
					size="sm"
					variant="outline"
				>
					Load more
				</Button>
			) : null}
			{me ? (
				// The feed's reply box, like comments everywhere else (#1365).
				<CommentComposer
					onSend={(message) => post.mutateAsync(message)}
					placeholder="Leave a comment…"
				/>
			) : (
				<SteamSignInButton label="Login via Steam to Comment" />
			)}
		</section>
	);
}

const loadReasonView = () => import("./reason-dialog-view");

/* The dialog's code loads on first open (components/core/lazy-dialog.tsx). */
const ReasonDialogView = dynamic(
	() => loadReasonView().then((m) => m.ReasonDialogView),
	{ ssr: false }
);

/** Confirmation dialog that asks for a reason (close / delete). */
export function ReasonDialog({
	trigger,
	onConfirm,
	...text
}: ReasonDialogText & {
	trigger: TriggerElement;
	onConfirm: (reason: string) => void;
}) {
	const { isOpen, mounted, setOpen } = useLazyDialogState();
	const opener = useLazyDialogTrigger({
		isOpen,
		onOpen: () => setOpen(true),
		preload: preloadChunk(loadReasonView),
		trigger,
	});
	return (
		<>
			{opener.node}
			{mounted ? (
				<ReasonDialogView
					{...text}
					finalFocus={opener.ref}
					onConfirm={onConfirm}
					open={isOpen}
					setOpen={setOpen}
				/>
			) : null}
		</>
	);
}

/** Editable list of strings (options, tags, …). */
export function StringListInput({
	values,
	onChange,
	placeholder,
	addLabel = "Add more",
	disabled,
	min = 0,
}: {
	values: string[];
	onChange: (values: string[]) => void;
	placeholder?: (index: number) => string;
	addLabel?: string;
	disabled?: boolean;
	min?: number;
}) {
	return (
		<div className="space-y-2">
			{values.map((value, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: rows are positional and have no identity
				<div className="flex gap-2" key={index}>
					<PlainInput
						aria-label={placeholder?.(index) || `Option ${index + 1}`}
						className="h-8 w-full rounded-lg border border-transparent bg-input px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-50 dark:bg-input/30"
						disabled={disabled}
						onChange={(e) =>
							onChange(values.map((v, i) => (i === index ? e.target.value : v)))
						}
						placeholder={placeholder?.(index)}
						value={value}
					/>
					<Button
						aria-label="Remove"
						disabled={disabled || values.length <= min}
						onClick={() => onChange(values.filter((_, i) => i !== index))}
						size="icon"
						type="button"
						variant="ghost"
					>
						×
					</Button>
				</div>
			))}
			<Button
				disabled={disabled}
				onClick={() => onChange([...values, ""])}
				size="sm"
				type="button"
				variant="outline"
			>
				{addLabel}
			</Button>
		</div>
	);
}

/** Comma/enter separated tag editor. */
export function TagsInput({
	id,
	value,
	onChange,
}: {
	id?: string;
	value: string[];
	onChange: (tags: string[]) => void;
}) {
	const [draft, setDraft] = useState("");
	const commit = () => {
		const tags = draft
			.split(",")
			.map((t) => t.trim())
			.filter((t) => t && !value.includes(t));
		if (tags.length) {
			onChange([...value, ...tags].slice(0, 20));
		}
		setDraft("");
	};
	return (
		<div className="flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-transparent bg-input px-1.5 py-1">
			{value.map((tag) => (
				<button
					className="rounded-md bg-secondary px-1.5 py-0.5 text-xs hover:line-through"
					key={tag}
					onClick={() => onChange(value.filter((t) => t !== tag))}
					type="button"
				>
					{tag} ×
				</button>
			))}
			<PlainInput
				aria-label="Add tag"
				className="h-6 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
				id={id}
				onBlur={commit}
				onChange={(e) => setDraft(e.target.value)}
				onKeyDown={(e) => {
					if (isTagEnd(e)) {
						e.preventDefault();
						commit();
					} else if (e.key === "Backspace" && !draft && value.length) {
						onChange(value.slice(0, -1));
					}
				}}
				placeholder={value.length ? "" : "Add tags…"}
				value={draft}
			/>
		</div>
	);
}
