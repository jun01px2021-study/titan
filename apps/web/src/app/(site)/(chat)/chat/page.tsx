import { isValidChannel } from "@hype/contracts/chat";
import type { SponsorSlot } from "@hype/contracts/sponsor-lines";
import type { Metadata } from "next";
import { cookies } from "next/headers";

import { chatHref } from "@/components/chat/channel-identity";
import { ChatApp } from "@/components/chat/chat-app";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGet } from "@/lib/api";
import { CHAT_SPONSOR_COOKIE, openSponsorLine } from "@/lib/chat-sponsor";
import { NOINDEX, pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

/** Signed out, the page is only a sign-in prompt: kept out of search. */
export const metadata: Metadata = {
	...pageMetadata({
		description:
			"Chat with players on every Titan server, from the site or in the game.",
		path: "/chat",
		title: "Chat",
	}),
	...NOINDEX,
};

interface Props {
	/** `?channel=global` or `?channel=<host:port>` opens that channel. */
	searchParams: Promise<{ channel?: string | string[] }>;
}

export default async function ChatPage({ searchParams }: Props) {
	const [me, { channel }, cookieStore] = await Promise.all([
		getMe(),
		searchParams,
		cookies(),
	]);
	if (!me) {
		const picked =
			typeof channel === "string" && isValidChannel(channel) ? channel : null;
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={chatHref(picked)}
					description="Chat runs across the entire server network. Sign in with Steam to join the conversation."
					title="Sign in to chat"
				/>
			</PageContainer>
		);
	}
	const sponsor = await apiGet<SponsorSlot>("/api/chat/sponsor").catch(
		() => null
	);
	return (
		<ChatApp
			initialSponsor={openSponsorLine(
				sponsor?.line,
				cookieStore.get(CHAT_SPONSOR_COOKIE)?.value
			)}
		/>
	);
}
