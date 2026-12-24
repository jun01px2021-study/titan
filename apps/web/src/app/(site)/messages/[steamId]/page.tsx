import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { ConversationPane } from "@/components/social/messages/conversation";
import type { ConversationView } from "@/components/social/messages/message-queries";
import { apiGet } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Messages" };

const STEAM_ID = /^\d{17}$/u;

interface Props {
	params: Promise<{ steamId: string }>;
}

export default async function ConversationPage({ params }: Props) {
	const [me, { steamId }] = await Promise.all([getMe(), params]);
	if (!STEAM_ID.test(steamId)) {
		notFound();
	}
	if (!me) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={`/messages/${steamId}`}
					description="Sign in with Steam to write to other players."
					title="Sign in to see your messages"
				/>
			</PageContainer>
		);
	}
	// Your own address has no conversation in it.
	if (me.user.steamId === steamId) {
		redirect("/messages");
	}
	const initial = await orNotFound(
		apiGet<ConversationView>(`/api/social/messages/${steamId}`)
	);
	return <ConversationPane initial={initial} steamId={steamId} />;
}
