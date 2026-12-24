import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { GroupPane } from "@/components/social/messages/groups/group-pane";
import type { ChatView } from "@/components/social/messages/groups/group-queries";
import { apiGetOrNull } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Group" };

const CHAT_ID = /^[a-f0-9]{24}$/u;

interface Props {
	params: Promise<{ id: string }>;
}

export default async function GroupPage({ params }: Props) {
	const [me, { id }] = await Promise.all([getMe(), params]);
	if (!CHAT_ID.test(id)) {
		notFound();
	}
	if (!me) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL={`/messages/group/${id}`}
					description="Sign in with Steam to write to other players."
					title="Sign in to see your messages"
				/>
			</PageContainer>
		);
	}
	const initial = await apiGetOrNull<ChatView>(`/api/social/group-chats/${id}`);
	return <GroupPane id={id} initial={initial} key={id} />;
}
