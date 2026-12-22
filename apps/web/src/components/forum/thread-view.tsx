"use client";

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
	ArchiveIcon,
	BellIcon,
	BellOffIcon,
	BookmarkIcon,
	CodeIcon,
	FlagIcon,
	LinkIcon,
	LockIcon,
	PencilIcon,
	ShieldIcon,
	SmilePlusIcon,
	Trash2Icon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { lazy, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { preloadChunk } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";
import { PopIcon } from "@/components/core/micro/pop-icon";
import { Num } from "@/components/core/num";
import { BackLink } from "@/components/site/back-link";
import { RelativeTime } from "@/components/site/relative-time";
import { EditedLabel } from "@/components/social/edit-history";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import { api } from "@/lib/api-client";
import { TAP_AREA } from "@/lib/tap-area";
import { toast } from "@/lib/toast";
import { AuthorChip } from "./author-chip";
import { type CommentsData, ThreadComments } from "./comments";
import { EmotePicker } from "./emote-picker";
import { ForumMarkdown } from "./forum-markdown";
import { PollCard } from "./poll-card";
import { TagPill } from "./tag-pill";
import { ThreadInsightsSlot } from "./thread-insights-slot";
import { Reactions, Stats } from "./thread-stats";
import type { ThreadDetail } from "./types";
import {
	type ThreadActions,
	threadKey,
	useThreadActions,
} from "./use-thread-actions";

export { threadKey } from "./use-thread-actions";

/* Staff actions (#1172): a chunk of its own, loaded on the first press. */
const loadStaffMenu = () => import("./staff-thread-menu");
const StaffThreadMenu = lazy(() =>
	loadStaffMenu().then((m) => ({ default: m.StaffThreadMenu }))
);
const preloadStaffMenu = preloadChunk(loadStaffMenu);
const STAFF_TRIGGER = (
	<Button
		aria-label="Staff actions"
		className={cn("ml-1", TAP_AREA)}
		size="sm"
		variant="outline"
	/>
);
const STAFF_ICON = (
	<>
		<ShieldIcon />
		<span aria-hidden>Staff</span>
	</>
);

function ThreadHeaderRow({
	detail,
	actions,
	source,
	setSource,
}: {
	detail: ThreadDetail;
	actions: ThreadActions;
	source: boolean;
	setSource: (update: (s: boolean) => boolean) => void;
}) {
	const { thread, viewer } = detail;
	const { id } = thread;
	const copyLink = () => {
		navigator.clipboard
			.writeText(`${window.location.origin}/forum/thread/${id}`)
			.then(() => toast.success("Link copied."))
			.catch(() => toast.error("Could not copy the link."));
	};
	return (
		<div className="flex flex-wrap items-center gap-3">
			<AuthorChip author={thread.author} size="md" />
			<span className="text-muted-foreground text-xs">
				<Num value={thread.author.posts} /> posts ·{" "}
				<RelativeTime date={thread.createdAt} withTitle />
				{thread.editedAt ? (
					<>
						{" · "}
						<EditedLabel date={thread.editedAt} id={thread.id} type="thread" />
					</>
				) : null}
			</span>
			{/* Phones: 12px apart, so the 40px tap areas do not overlap. */}
			<div className="ml-auto flex items-center gap-0.5 max-md:gap-3">
				<Button
					aria-label="Copy thread link"
					className={TAP_AREA}
					onClick={copyLink}
					size="icon-sm"
					variant="ghost"
				>
					<LinkIcon />
				</Button>
				<Button
					aria-label="View source"
					aria-pressed={source}
					className={TAP_AREA}
					onClick={() => setSource((s) => !s)}
					size="icon-sm"
					variant={source ? "secondary" : "ghost"}
				>
					<CodeIcon />
				</Button>
				{viewer.signedIn && !viewer.isAuthor ? (
					<ReportContentDialog
						targetId={id}
						trigger={
							<Button
								aria-label="Report thread"
								className={TAP_AREA}
								size="icon-sm"
								variant="ghost"
							/>
						}
						type="forum_thread"
					>
						<FlagIcon />
					</ReportContentDialog>
				) : null}
				{viewer.canDelete && !viewer.canModerate ? (
					<ConfirmDialog
						confirmLabel="Delete"
						description="This thread will be removed and will no longer be available for viewing. Are you sure you want to continue?"
						destructive
						hold
						onConfirm={() => actions.remove.mutate()}
						title="Delete Thread"
						trigger={
							<Button
								aria-label="Delete thread"
								className={TAP_AREA}
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<Trash2Icon />
					</ConfirmDialog>
				) : null}
				{viewer.canModerate ? (
					<LazyMenu
						popup={
							<StaffThreadMenu
								actions={actions}
								detail={detail}
								icon={STAFF_ICON}
								trigger={STAFF_TRIGGER}
							/>
						}
						preload={preloadStaffMenu}
						trigger={STAFF_TRIGGER}
					>
						{STAFF_ICON}
					</LazyMenu>
				) : null}
			</div>
		</div>
	);
}

function ThreadFooterRow({
	detail,
	actions,
}: {
	detail: ThreadDetail;
	actions: ThreadActions;
}) {
	const { thread, viewer } = detail;
	const { id } = thread;
	const usedEmotes = new Set(detail.reactions.map((r) => r.emote.id));
	return (
		<div className="flex flex-wrap items-center gap-2">
			{thread.tags.map((t) => (
				<TagPill key={t.id} tag={t} />
			))}
			<div className="ml-auto flex items-center gap-1.5">
				{viewer.signedIn ? (
					<EmotePicker
						exclude={usedEmotes}
						onPick={(e) => actions.react.mutate(e.id)}
						trigger={
							<Button className={TAP_AREA} size="sm" variant="outline" />
						}
					>
						<SmilePlusIcon />
						React
					</EmotePicker>
				) : null}
				{viewer.signedIn ? (
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									aria-label={viewer.subscribed ? "Unsubscribe" : "Subscribe"}
									aria-pressed={viewer.subscribed}
									className={TAP_AREA}
									disabled={actions.subscribe.isPending}
									onClick={() => actions.subscribe.mutate()}
									size="icon-sm"
									variant={viewer.subscribed ? "secondary" : "outline"}
								/>
							}
						>
							<PopIcon on={viewer.subscribed}>
								{viewer.subscribed ? <BellIcon /> : <BellOffIcon />}
							</PopIcon>
						</TooltipTrigger>
						<TooltipContent>
							{viewer.subscribed
								? "Unsubscribe and stop receiving notifications for new activity"
								: "Get notifications when there is new activity on this thread"}
						</TooltipContent>
					</Tooltip>
				) : null}
				{viewer.canEdit ? (
					<Button
						className={TAP_AREA}
						nativeButton={false}
						render={<Link href={`/forum/thread/${id}/edit` as Route} />}
						size="sm"
						variant="outline"
					>
						<PencilIcon />
						Edit
					</Button>
				) : null}
			</div>
		</div>
	);
}

/** Single thread view (legacy load_thread.php). */
export function ThreadView({
	initial,
	initialComments,
	initialSource = false,
}: {
	initial: ThreadDetail;
	initialComments: CommentsData;
	initialSource?: boolean;
}) {
	const { id } = initial.thread;
	const { data: detail } = useQuery({
		initialData: initial,
		queryFn: () => api.get<ThreadDetail>(`/api/forum/threads/${id}`),
		queryKey: threadKey(id),
		staleTime: 15_000,
	});
	const [source, setSource] = useState(initialSource);
	const actions = useThreadActions(detail);
	const viewed = useRef<boolean>(false);
	const { thread, viewer } = detail;

	// A read: the unique view (+5 trending) for a signed-in player, and the
	// author's Insights (views once a reader a day, signed out too; #1213).
	useEffect(() => {
		if (!viewed.current && thread.deleted === 0) {
			viewed.current = true;
			api.post(`/api/forum/threads/${id}/view`).catch(() => undefined);
		}
	}, [id, thread.deleted]);

	if (thread.deleted !== 0) {
		return (
			<Empty className="rounded-2xl bg-card">
				<EmptyHeader>
					<EmptyTitle>
						{thread.deleted === 1
							? "The author has deleted this thread."
							: "This thread was deleted by an administrator."}
					</EmptyTitle>
					<EmptyDescription>
						<Link
							className="underline underline-offset-2"
							href={"/forum" as Route}
						>
							Back to the forum
						</Link>
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<div className="space-y-6">
			<article className="space-y-4">
				<BackLink className="mb-5" href={"/forum" as Route}>
					Forum
				</BackLink>
				<h1 className="flex items-start gap-2 text-balance font-display font-extrabold text-[clamp(1.75rem,8.6vw,2.5rem)] uppercase leading-[0.95]">
					{thread.pinned ? (
						<BookmarkIcon
							aria-label="Pinned"
							className="mt-1 size-6 shrink-0 fill-current"
						/>
					) : null}
					{thread.locked ? (
						<LockIcon aria-label="Locked" className="mt-1 size-6 shrink-0" />
					) : null}
					{thread.archived ? (
						<ArchiveIcon
							aria-label="Archived"
							className="mt-1 size-6 shrink-0"
						/>
					) : null}
					<span className="min-w-0 [overflow-wrap:anywhere]">
						{thread.title}
					</span>
				</h1>

				<ThreadHeaderRow
					actions={actions}
					detail={detail}
					setSource={setSource}
					source={source}
				/>
				{source ? (
					<pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-tint p-4 font-sans text-sm">
						{thread.message}
					</pre>
				) : (
					<ForumMarkdown className="text-[15px]" html={thread.html} />
				)}

				<ThreadFooterRow actions={actions} detail={detail} />
				<Reactions
					onToggle={(emoteId) => actions.react.mutate(emoteId)}
					reactions={detail.reactions}
					signedIn={viewer.signedIn}
					threadId={id}
				/>
			</article>

			{detail.poll ? (
				<PollCard
					onVoted={(poll) => actions.setDetail((d) => ({ ...d, poll }))}
					poll={detail.poll}
					signedIn={viewer.signedIn}
					threadId={id}
				/>
			) : null}

			<ThreadInsightsSlot className="lg:hidden" detail={detail} />
			<Stats detail={detail} />

			<ThreadComments
				archived={thread.archived}
				canComment={viewer.canComment}
				initial={initialComments}
				locked={thread.locked}
				marks={{ author: thread.author, viewerIsAuthor: viewer.isAuthor }}
				onChanged={actions.refresh}
				signedIn={viewer.signedIn}
				threadId={id}
			/>
		</div>
	);
}
