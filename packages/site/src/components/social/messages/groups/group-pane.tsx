"use client";

// A guild chat at /messages/guild or a group at /messages/group/<id> (#1964),
// beside the list that Chat and Messages share. It is the conversation page
// (../conversation.tsx) with several players in it.
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";

import { typingLabel } from "@/components/chat/chat-stream";
import { MoreSkeleton } from "@/components/site/load-more";
import {
	GROUP_CHATS_KEY,
	groupChatKey,
	groupTypingKey,
} from "@/lib/live/query-keys";

import {
	ConversationNotice,
	ConversationShape,
	FRAME,
	Note,
	OlderMessages,
} from "../conversation-parts";
import { MessageComposer } from "../message-composer";
import { MessageList } from "../message-list";
import { emotesOf } from "../message-queries";
import { GroupHeader, HeaderBar } from "./group-header";
import { GroupInvite } from "./group-invite";
import {
	type ChatCard,
	type ChatMessageView,
	type ChatView,
	useGroupChat,
	useGroupChats,
	useGroupTyping,
	useReadGroupChat,
	useSendGroupMessage,
	useTypingSignal,
} from "./group-queries";
import { SAMPLE_CHAT, SAMPLE_GROUP_MESSAGES } from "./group-samples";
import { isGone } from "./group-text";
import { useMessageTasks } from "./message-tasks";

/** The page while it loads, from layout samples. */
export function GroupSkeleton() {
	return (
		<ConversationShape
			header={<HeaderBar chat={SAMPLE_CHAT} />}
			id="group-conversation"
		>
			<MessageList
				emotes={{}}
				label="Messages"
				messages={SAMPLE_GROUP_MESSAGES}
				name=""
			/>
		</ConversationShape>
	);
}

/** Who writes now. Its line is always there, so the box does not jump. */
function TypingLine({ chat }: { chat: ChatCard }) {
	const typing = useGroupTyping(chat);
	return (
		<p
			className="h-4 truncate px-6 text-muted-foreground text-xs"
			role="status"
		>
			{typingLabel(typing.data?.items ?? [])}
		</p>
	);
}

function Composer({ chat }: { chat: ChatCard }) {
	const send = useSendGroupMessage(chat);
	const onType = useTypingSignal(chat.ref);
	return (
		<MessageComposer
			name={chat.name}
			onType={onType}
			send={send}
			status={<TypingLine chat={chat} />}
			to={chat.id}
		/>
	);
}

const isRead = ({ readByAll }: ChatMessageView) => readByAll === true;

function OpenChat({
	initial,
	onGone,
}: {
	initial: ChatView;
	onGone: () => void;
}) {
	const query = useGroupChat(initial);
	const pages = query.data?.pages ?? [initial];
	const { chat, rank, silenced, unread } = pages[0] ?? initial;
	const messages = pages.flatMap((page) => page.items);
	const tasks = useMessageTasks(chat);
	useReadGroupChat(chat, messages[0]?.seq, unread);
	const gone = isGone(query.error);
	useEffect(() => {
		if (gone) {
			onGone();
		}
	}, [gone, onGone]);

	return (
		<div className={FRAME}>
			<GroupHeader chat={chat} rank={rank} />
			{messages.length > 0 ? (
				<MessageList
					actions={tasks.actions}
					emotes={emotesOf(pages)}
					isRead={isRead}
					label={`Messages in ${chat.name}`}
					menu={tasks.menu}
					messages={messages}
					name=""
					older={<OlderMessages query={query} />}
					ticks={tasks.ticks}
				/>
			) : (
				<Empty>
					<EmptyHeader>
						<EmptyTitle>No messages yet</EmptyTitle>
						<EmptyDescription>
							Only the players in this chat can read it, and only messages sent
							after they joined.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
			{silenced ? (
				<Note>
					<p>An officer muted you in this chat. You can still read it.</p>
				</Note>
			) : (
				<Composer chat={chat} key={chat.id} />
			)}
			{tasks.dialogs}
		</div>
	);
}

/**
 * At the address of a chat the viewer is not in: the invite when they have
 * one, else why there is nothing. Nothing of the chat stays in this browser.
 */
function NoChat({ id }: { id: string }) {
	const queryClient = useQueryClient();
	useEffect(() => {
		queryClient.removeQueries({ queryKey: groupChatKey(id) });
		queryClient.removeQueries({ queryKey: groupTypingKey(id) });
		queryClient.invalidateQueries({ queryKey: GROUP_CHATS_KEY });
	}, [id, queryClient]);
	const list = useGroupChats();
	const invite = list.data?.invites.find((asked) => asked.id === id);
	if (list.isPending) {
		return (
			<ConversationNotice>
				<div className="mx-auto w-full max-w-sm px-4 md:pt-10">
					<MoreSkeleton className="h-28 rounded-2xl" label="Loading the chat" />
				</div>
			</ConversationNotice>
		);
	}
	return (
		<ConversationNotice>
			{invite ? (
				<div className="mx-auto w-full max-w-sm px-4 md:pt-10">
					<GroupInvite invite={invite} />
				</div>
			) : (
				<Empty>
					<EmptyHeader>
						<EmptyTitle>You are not in this chat</EmptyTitle>
						<EmptyDescription>
							Only its players can read it. If you were in it, you left, were
							removed, or it was deleted.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button
							nativeButton={false}
							render={<Link href="/messages" />}
							variant="outline"
						>
							Back to messages
						</Button>
					</EmptyContent>
				</Empty>
			)}
		</ConversationNotice>
	);
}

function NoGuild() {
	return (
		<ConversationNotice>
			<Empty>
				<EmptyHeader>
					<EmptyTitle>You are not in a guild</EmptyTitle>
					<EmptyDescription>
						Every guild has a chat for its members.
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button
						nativeButton={false}
						render={<Link href="/guilds" />}
						variant="outline"
					>
						Find a guild
					</Button>
				</EmptyContent>
			</Empty>
		</ConversationNotice>
	);
}

export function GroupPane({
	id,
	initial,
	onGone,
}: {
	/** The id in the address; null at /messages/guild. */
	id: string | null;
	/** The newest page, as the server page read it; null when not in it. */
	initial: ChatView | null;
	/** The viewer is not in the chat any more: drop what was read of it. */
	onGone?: () => void;
}) {
	// Bound to what the server said: after an accepted invite the page is read
	// again, and the new answer opens the chat.
	const [left, setLeft] = useState<ChatView | null>(null);
	if (initial && left !== initial) {
		return (
			<OpenChat
				initial={initial}
				key={initial.chat.id}
				onGone={() => {
					setLeft(initial);
					onGone?.();
				}}
			/>
		);
	}
	const gone = id ?? (initial ?? left)?.chat.id;
	return gone ? <NoChat id={gone} /> : <NoGuild />;
}
