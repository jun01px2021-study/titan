"use client";

// One conversation at /messages/<SteamID64> (#249), beside the list that Chat
// and Messages share: the player on top, the messages in the middle and the
// box at the bottom, or why there is none.
import type { PrivateMessageStop } from "@hype/contracts/private-messages";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MoreSkeleton } from "@/components/site/load-more";
import { QueryError } from "@/components/site/query-state";
import { SampleSkeleton } from "@/components/site/skullet";
import { AuthorAvatar, AuthorLine } from "@/components/social/author";
import { UnblockButton } from "@/components/social/profile-follow";
import { PlayerLink } from "@/components/social/profile-hover";
import type { AuthorSummary } from "@/components/social/types";

import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";
import {
	type ConversationView,
	emotesOf,
	useConversation,
	useReadOnView,
} from "./message-queries";
import { SAMPLE_MESSAGES, SAMPLE_PLAYER } from "./message-samples";

const FRAME = "flex min-h-0 flex-1 flex-col";

/** Phones only: from `md` the list is beside the conversation. */
function BackToInbox() {
	return (
		<Button
			aria-label="Back to messages"
			className="rounded-full md:hidden"
			nativeButton={false}
			render={<Link href="/messages" />}
			size="icon-lg"
			title="Back to messages"
			variant="ghost"
		>
			<ArrowLeftIcon />
		</Button>
	);
}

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

function Note({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 py-4 text-center text-muted-foreground text-sm">
			{children}
		</div>
	);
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
			<MessageComposer
				key={player.steamId}
				name={player.name}
				steamId={player.steamId}
			/>
		</>
	);
}

/** The page while it loads, from layout samples. */
export function ConversationSkeleton() {
	return (
		<SampleSkeleton id="conversation" label="Loading the conversation">
			<div className={FRAME}>
				{SAMPLE_PLAYER ? <Header player={SAMPLE_PLAYER} /> : null}
				<MessageList emotes={{}} messages={SAMPLE_MESSAGES} name="" />
				<div className="px-4 pt-2 pb-4">
					<div className="h-10 rounded-[22px] bg-input" />
				</div>
			</div>
		</SampleSkeleton>
	);
}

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
	useReadOnView(steamId, messages[0]?.seq, view?.unread ?? 0);

	if (!view) {
		return query.error ? (
			<div className={FRAME}>
				<h1 className="sr-only">Messages</h1>
				<div className="px-3 py-3 md:hidden">
					<BackToInbox />
				</div>
				<QueryError
					error={query.error}
					onRetry={() => query.refetch()}
					title="Couldn't load this conversation"
				/>
			</div>
		) : (
			<ConversationSkeleton />
		);
	}

	let older: ReactNode = null;
	if (query.isFetchingNextPage) {
		older = (
			<div className="pb-3">
				<MoreSkeleton
					className="h-10 rounded-xl"
					label="Loading older messages"
				/>
			</div>
		);
	} else if (query.hasNextPage) {
		older = (
			<div className="flex justify-center pb-3">
				<Button
					onClick={() => query.fetchNextPage()}
					size="sm"
					variant="outline"
				>
					Show older messages
				</Button>
			</div>
		);
	}

	return (
		<div className={FRAME}>
			<Header player={view.player} />
			{messages.length > 0 ? (
				<MessageList
					emotes={emotesOf(query.data?.pages)}
					messages={messages}
					name={view.player.name}
					older={older}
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
		</div>
	);
}
