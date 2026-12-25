"use client";

// One conversation at /messages/<SteamID64> (#249), beside the list that Chat
// and Messages share: the player on top, the messages in the middle and the
// box at the bottom, or why there is none.
import type { PrivateMessageStop } from "@hype/contracts/private-messages";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import Link from "next/link";
import { useState } from "react";

import { AuthorAvatar, AuthorLine } from "@/components/social/author";
import { UnblockButton } from "@/components/social/profile-follow";
import { PlayerLink } from "@/components/social/profile-hover";
import type { AuthorSummary } from "@/components/social/types";
import { ReportContentDialog } from "@/components/support/report-content-dialog";

import {
	BackToInbox,
	ConversationError,
	ConversationShape,
	FRAME,
	Note,
	OlderMessages,
} from "./conversation-parts";
import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";
import {
	type ConversationView,
	emotesOf,
	useConversation,
	useReadConversation,
	useSendMessage,
} from "./message-queries";
import { useMessageRows } from "./message-rows";
import { SAMPLE_MESSAGES, SAMPLE_PLAYER } from "./message-samples";
import { MessageTicks } from "./message-ticks";
import { ReportMessage } from "./report-message";

function Header({ player }: { player: AuthorSummary }) {
	return (
		<header className="flex items-center gap-3 px-3 py-3 md:px-5">
			<BackToInbox />
			<h1 className="sr-only">Messages with {player.name}</h1>
			{/* The name next to it is the link that keyboards and readers use. */}
			<PlayerLink
				aria-hidden="true"
				className="shrink-0"
				steamId={player.steamId}
				tabIndex={-1}
			>
				<AuthorAvatar author={player} size="lg" />
			</PlayerLink>
			<AuthorLine author={player} className="flex-1" />
		</header>
	);
}

const stopText = (stop: PrivateMessageStop, name: string): string => {
	switch (stop) {
		case "blocking":
			return `You blocked ${name}. Unblock them to write to each other.`;
		case "friends_only":
			return `${name} only takes private messages from friends.`;
		case "nobody":
			return `${name} does not take private messages.`;
		default:
			return `You cannot write to ${name}: they blocked you.`;
	}
};

function Composer({ player }: { player: AuthorSummary }) {
	const send = useSendMessage(player.steamId);
	return <MessageComposer name={player.name} send={send} to={player.steamId} />;
}

/** The box, or why the viewer cannot write here. */
function Foot({ view }: { view: ConversationView }) {
	const { player, replyStop, stop } = view;
	if (stop) {
		return (
			<Note>
				<p>{stopText(stop, player.name)}</p>
				{stop === "blocking" ? (
					<UnblockButton name={player.name} steamId={player.steamId} />
				) : null}
			</Note>
		);
	}
	return (
		<>
			{replyStop ? (
				<Note>
					<p>
						{player.name} cannot answer you: you take private messages from{" "}
						{replyStop === "nobody" ? "nobody" : "friends only"}.{" "}
						<Link
							className="text-foreground underline underline-offset-4"
							href="/settings/privacy"
						>
							Change it in Settings
						</Link>
					</p>
				</Note>
			) : null}
			<Composer key={player.steamId} player={player} />
		</>
	);
}

/** The page while it loads, from layout samples. */
export function ConversationSkeleton() {
	return (
		<ConversationShape
			header={SAMPLE_PLAYER ? <Header player={SAMPLE_PLAYER} /> : null}
			id="conversation"
		>
			<MessageList
				emotes={{}}
				label="Messages"
				messages={SAMPLE_MESSAGES}
				name=""
			/>
		</ConversationShape>
	);
}

type Message = ConversationView["items"][number];

const isRead = (message: Message) => Boolean(message.readAt);
const ticks = (message: Message) => <MessageTicks message={message} />;
/** Beside the other player's messages: Report. */
const actions = ({ id, mine }: Message) =>
	mine ? null : <ReportMessage id={id} />;

export function ConversationPane({
	initial,
	steamId,
}: {
	/** The newest page, as the server page read it. */
	initial?: ConversationView;
	steamId: string;
}) {
	const query = useConversation(steamId, initial);
	const view = query.data?.pages[0];
	const messages = query.data?.pages.flatMap((page) => page.items) ?? [];
	const messageRows = useMessageRows();
	/** The message a report from the right-click menu is about. */
	const [reported, setReported] = useState<string | null>(null);
	useReadConversation(steamId, messages[0]?.seq, view?.unread ?? 0);

	if (!view) {
		return query.error ? (
			<ConversationError error={query.error} onRetry={() => query.refetch()} />
		) : (
			<ConversationSkeleton />
		);
	}

	return (
		<div className={FRAME}>
			<Header player={view.player} />
			{messages.length > 0 ? (
				<MessageList
					actions={actions}
					emotes={emotesOf(query.data?.pages)}
					isRead={isRead}
					label={`Messages with ${view.player.name}`}
					menu={(message) => [
						...messageRows(message, view.player),
						...(message.mine
							? []
							: [
									{
										id: "report" as const,
										label: "Report",
										run: () => setReported(message.id),
									},
								]),
					]}
					messages={messages}
					name={view.player.name}
					older={<OlderMessages query={query} />}
					ticks={ticks}
				/>
			) : (
				<Empty>
					<EmptyHeader>
						<EmptyTitle>No messages with {view.player.name} yet</EmptyTitle>
						<EmptyDescription>
							Only the two of you can read this conversation. If a message
							breaks the rules, you can report it to staff.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
			<Foot view={view} />
			{reported ? (
				<ReportContentDialog
					onOpenChange={(open) => (open ? undefined : setReported(null))}
					open
					targetId={reported}
					type="private_message"
				/>
			) : null}
		</div>
	);
}
