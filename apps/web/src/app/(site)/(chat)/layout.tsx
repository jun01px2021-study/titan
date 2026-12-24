import { cookies } from "next/headers";
import { type ReactNode, Suspense } from "react";

import { ChatShell } from "@/components/chat/chat-shell";
import { ChatSkeleton } from "@/components/chat/page-skeletons";
import { CHAT_LIST_COOKIE, parseChatListWidth } from "@/lib/chat-list-width";
import { getMe } from "@/lib/session";

/** Signed out, both pages are only a sign-in prompt. */
async function Shell({ children }: { children: ReactNode }) {
	const [me, cookieStore] = await Promise.all([getMe(), cookies()]);
	if (!me) {
		return children;
	}
	return (
		<ChatShell
			initialListWidth={parseChatListWidth(
				cookieStore.get(CHAT_LIST_COOKIE)?.value
			)}
		>
			{children}
		</ChatShell>
	);
}

/**
 * Chat and Messages share one sidebar (#249). It belongs to this layout, so
 * going from a channel to a player keeps the list and its place.
 */
export default function ChatLayout({ children }: { children: ReactNode }) {
	return (
		<Suspense fallback={<ChatSkeleton />}>
			<Shell>{children}</Shell>
		</Suspense>
	);
}
