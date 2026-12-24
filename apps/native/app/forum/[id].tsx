import { router, Stack, useLocalSearchParams } from "expo-router";
import { Button } from "heroui-native";
import { useEffect, useRef, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Byline, CommentRow } from "@/components/forum/comment-row";
import { ReplyComposer } from "@/components/forum/reply-composer";
import { LoadMore, Refresh, StateView } from "@/components/ui";
import { useApi, useInfiniteApi } from "@/hooks/use-api";
import { formatNumber, htmlToText } from "@/lib/format";
import { type ForumRow, forumRows } from "@/lib/forum";
import { paths } from "@/lib/query-keys";
import type { ForumComment, ForumCommentList, ThreadDetail } from "@/lib/types";

// A crash in this screen keeps the header / tab bar and offers "Go home".
export { ErrorFallback as ErrorBoundary } from "@/components/error-fallback";

/** Rows are measured as they are drawn: a far one takes a few steps. */
const MAX_SCROLL_STEPS = 20;
const SCROLL_STEP_MS = 100;

/** Scrolls the list to `target` once, when its row has loaded. */
function useScrollTo(rows: ForumRow[], target: string | null) {
	const list = useRef<FlatList<ForumRow>>(null);
	const done = useRef<string | null>(null);
	const steps = useRef(0);
	const index = target ? rows.findIndex((row) => row.id === target) : -1;

	useEffect(() => {
		if (index < 0 || done.current === target) {
			return;
		}
		const timer = setTimeout(() => {
			done.current = target;
			steps.current = 0;
			list.current?.scrollToIndex({ index, viewPosition: 0.2 });
		}, SCROLL_STEP_MS);
		return () => clearTimeout(timer);
	}, [index, target]);

	const onScrollToIndexFailed = (info: {
		highestMeasuredFrameIndex: number;
		index: number;
	}) => {
		if (steps.current >= MAX_SCROLL_STEPS) {
			return;
		}
		steps.current += 1;
		list.current?.scrollToIndex({
			animated: false,
			index: Math.max(info.highestMeasuredFrameIndex, 0),
		});
		setTimeout(
			() =>
				list.current?.scrollToIndex({ index: info.index, viewPosition: 0.2 }),
			SCROLL_STEP_MS
		);
	};
	return { list, onScrollToIndexFailed };
}

function ThreadHeader({
	detail,
	onShowAll,
}: {
	detail: ThreadDetail;
	/** Set while only one conversation shows (opened from a notification). */
	onShowAll?: () => void;
}) {
	const { stats, thread } = detail;
	return (
		<View className="gap-3 border-border border-b p-4">
			<Text className="font-bold text-foreground text-xl">{thread.title}</Text>
			<Byline author={thread.author} date={thread.createdAt} />
			<Text
				className="text-foreground leading-6"
				numberOfLines={onShowAll ? 3 : undefined}
				selectable
			>
				{htmlToText(thread.html)}
			</Text>
			<Text className="text-muted text-xs">
				{formatNumber(stats.views)} views · {formatNumber(stats.comments)}{" "}
				comments · {formatNumber(stats.reactions)} reactions
			</Text>
			{onShowAll ? (
				<Button onPress={onShowAll} size="sm" variant="secondary">
					<Button.Label>Show the whole thread</Button.Label>
				</Button>
			) : null}
		</View>
	);
}

/** Why there is no box to write in. */
function NoReply({ detail }: { detail: ThreadDetail }) {
	const { thread, viewer } = detail;
	if (thread.archived || thread.locked) {
		return (
			<Text className="px-4 pt-3 text-center text-muted text-sm">
				This thread is {thread.archived ? "archived" : "locked"}. No further
				replies allowed.
			</Text>
		);
	}
	return viewer.signedIn ? null : (
		<View className="px-3 pt-2">
			<Button onPress={() => router.push("/me")} variant="secondary">
				<Button.Label>Sign in to reply</Button.Label>
			</Button>
		</View>
	);
}

export default function ThreadScreen() {
	const { comment, id } = useLocalSearchParams<{
		comment?: string;
		id: string;
	}>();
	const insets = useSafeAreaInsets();
	// The linked comment whose thread the reader asked to see in full.
	const [wholeFor, setWholeFor] = useState<string | null>(null);
	const [replyTo, setReplyTo] = useState<ForumComment | null>(null);
	const [posted, setPosted] = useState<string | null>(null);
	// Opened at a comment: its conversation only, on whichever page it is.
	const focus = comment && comment !== wholeFor ? comment : null;
	const detail = useApi<ThreadDetail>(paths.forumThread(id));
	// Top-level comments come in pages of up to 100 (`nextCursor`).
	const comments = useInfiniteApi<ForumComment, ForumCommentList>(
		paths.forumComments(id),
		focus ? { focus } : undefined
	);
	const thread = detail.data?.thread;
	const canReply = detail.data?.viewer.canComment === true;
	const rows = thread ? forumRows(comments.items) : [];
	const target = posted ?? focus;
	const { list, onScrollToIndexFailed } = useScrollTo(rows, target);

	return (
		<KeyboardAvoidingView
			automaticOffset
			behavior="padding"
			style={{ flex: 1, paddingBottom: insets.bottom }}
		>
			<Stack.Screen options={{ title: thread?.title ?? "Thread" }} />
			<FlatList
				className="flex-1 bg-background"
				data={rows}
				keyboardShouldPersistTaps="handled"
				keyExtractor={(row) => row.id}
				ListEmptyComponent={
					thread ? (
						<StateView
							empty={{
								icon: "chatbubble-outline",
								title: focus ? "This comment was removed" : "No comments yet",
							}}
							error={comments.error}
							loading={comments.loading}
							onRetry={comments.refresh}
						/>
					) : (
						<StateView
							error={detail.error}
							loading={detail.loading}
							onRetry={detail.refresh}
						/>
					)
				}
				ListFooterComponent={
					thread ? (
						<LoadMore
							hasMore={comments.hasMore}
							loading={comments.fetchingMore}
							onPress={comments.loadMore}
						/>
					) : null
				}
				ListHeaderComponent={
					detail.data ? (
						<ThreadHeader
							detail={detail.data}
							onShowAll={focus ? () => setWholeFor(focus) : undefined}
						/>
					) : null
				}
				onEndReached={thread ? comments.loadMore : undefined}
				onEndReachedThreshold={0.5}
				onScrollToIndexFailed={onScrollToIndexFailed}
				ref={list}
				refreshControl={
					<Refresh
						onRefresh={async () => {
							await Promise.all([detail.refresh(), comments.refresh()]);
						}}
						refreshing={detail.refreshing}
					/>
				}
				renderItem={({ item }) => (
					<CommentRow
						highlighted={item.id === target}
						onReply={canReply ? setReplyTo : undefined}
						row={item}
					/>
				)}
			/>
			{canReply ? (
				<ReplyComposer
					onCancelReply={() => setReplyTo(null)}
					onPosted={(created) => {
						setReplyTo(null);
						setPosted(created.id);
						// A new comment is not part of the one conversation shown.
						if (focus && !created.parentId) {
							setWholeFor(focus);
						}
					}}
					replyTo={replyTo}
					threadId={id}
				/>
			) : null}
			{detail.data && !canReply ? <NoReply detail={detail.data} /> : null}
		</KeyboardAvoidingView>
	);
}
