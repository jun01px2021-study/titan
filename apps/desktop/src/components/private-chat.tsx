// Private messages, the guild chat and groups on the Chat page (#2034): the
// website's own list and conversations (packages/site), signed in as the
// launcher's account through `site_api`. The launcher adds its right-click
// menu and reads what the website's server reads before it draws a group.
import {
	type OwnMenu,
	OwnMenuProvider,
	type OwnMenuRow,
} from "@hype/site/components/site/own-menu";
import { RestOffScreen } from "@hype/site/components/site/rest-off-screen";
import { ConversationPane } from "@hype/site/components/social/messages/conversation";
import { ConversationError } from "@hype/site/components/social/messages/conversation-parts";
import {
	GroupPane,
	GroupSkeleton,
} from "@hype/site/components/social/messages/groups/group-pane";
import type { ChatView } from "@hype/site/components/social/messages/groups/group-queries";
import { Inbox } from "@hype/site/components/social/messages/inbox";
import { READ_CHAT_KEY } from "@hype/site/components/social/messages/message-queries";
import {
	QueryClientProvider,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import {
	CheckCheckIcon,
	CopyIcon,
	FlagIcon,
	type LucideIcon,
	MessageSquareIcon,
	Trash2Icon,
	UserIcon,
} from "lucide-react";
import { type ReactNode, type Ref, useCallback, useEffect } from "react";

import type { ChatPlace } from "../lib/chat-place";
import { keys } from "../lib/keys";
import { launcherFetch } from "../site/platform";
import { SITE_PAGE_KEY, siteQueries } from "../site/queries";
import "../site/site.css";
import { useContextMenu } from "./context-menu";

const ROW_ICONS: Record<OwnMenuRow["id"], LucideIcon> = {
	copy: CopyIcon,
	open: MessageSquareIcon,
	profile: UserIcon,
	reads: CheckCheckIcon,
	remove: Trash2Icon,
	report: FlagIcon,
};

/** The website's cache and the launcher's right-click menu around `children`. */
function SiteParts({ children }: { children: ReactNode }) {
	const menuFor = useContextMenu();
	const menu: OwnMenu = useCallback(
		(rows, title) =>
			menuFor(
				() => rows().map((row) => ({ ...row, icon: ROW_ICONS[row.id] })),
				title
			),
		[menuFor]
	);
	return (
		<QueryClientProvider client={siteQueries}>
			<OwnMenuProvider value={menu}>{children}</OwnMenuProvider>
		</QueryClientProvider>
	);
}

/** Guild, groups and players, under the channels in the same list. */
export function PrivateChatList({
	place,
	q,
	ref,
}: {
	place: ChatPlace | null;
	q: string;
	ref: Ref<HTMLElement>;
}) {
	const activeChat = place?.kind === "group" ? place.id : (place?.kind ?? null);
	return (
		<SiteParts>
			<Inbox
				activeChat={activeChat === "player" ? null : activeChat}
				activePlayer={place?.kind === "player" ? place.steamId : null}
				q={q}
				ref={ref}
			/>
		</SiteParts>
	);
}

/** Not in the chat (never was, left, removed): titan.tf says it with these. */
const NOT_IN_CHAT: ReadonlySet<number> = new Set([403, 404]);

/** The newest page of a chat; null when the player is not in it. */
async function readGroup(ref: string): Promise<ChatView | null> {
	const answer = await launcherFetch(`/api/social/group-chats/${ref}`);
	if (NOT_IN_CHAT.has(answer.status)) {
		return null;
	}
	if (!answer.ok) {
		throw new Error("titan.tf did not answer. Try again in a minute.");
	}
	return (await answer.json()) as ChatView;
}

function GroupConversation({ id }: { id: string | null }) {
	const client = useQueryClient();
	const queryKey = [...SITE_PAGE_KEY, "group-chat", id];
	const chat = useQuery({
		// Read anew at each visit, and gone with it.
		gcTime: 0,
		queryFn: () => readGroup(id ?? "guild"),
		queryKey,
		staleTime: Number.POSITIVE_INFINITY,
		// Each answer is a new page to GroupPane, also one with the same messages.
		structuralSharing: false,
	});
	if (chat.data !== undefined) {
		return (
			<GroupPane
				id={id}
				initial={chat.data}
				onGone={() => client.setQueryData(queryKey, null)}
			/>
		);
	}
	return chat.error ? (
		<ConversationError error={chat.error} onRetry={() => chat.refetch()} />
	) : (
		<GroupSkeleton />
	);
}

/**
 * The sidebar's number beside Chat is in the launcher's own cache, which the
 * website's components do not reach. A read chat leaves it at once, also
 * while the live connection is down.
 */
function useReadCounts() {
	const client = useQueryClient();
	useEffect(
		() =>
			siteQueries.getMutationCache().subscribe(({ mutation, type }) => {
				if (
					type === "updated" &&
					mutation.state.status === "success" &&
					mutation.options.mutationKey?.[0] === READ_CHAT_KEY
				) {
					client
						.invalidateQueries({ queryKey: keys.news })
						.catch(() => undefined);
				}
			}),
		[client]
	);
}

/** The open private chat, beside the list. */
export function PrivateConversation({ place }: { place: ChatPlace }) {
	useReadCounts();
	return (
		<SiteParts>
			{place.kind === "player" ? (
				<ConversationPane steamId={place.steamId} />
			) : (
				<GroupConversation id={place.kind === "group" ? place.id : null} />
			)}
			{/* Avatars move here as on the website (#1996). */}
			<RestOffScreen />
		</SiteParts>
	);
}
