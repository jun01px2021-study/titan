import type { Metadata } from "next";

import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { GroupPane } from "@/components/social/messages/groups/group-pane";
import type { ChatView } from "@/components/social/messages/groups/group-queries";
import { apiGetOrNull } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Guild chat" };

export default async function GuildChatPage() {
	if (!(await getMe())) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL="/messages/guild"
					description="Sign in with Steam to write to your guild."
					title="Sign in to see your guild chat"
				/>
			</PageContainer>
		);
	}
	const initial = await apiGetOrNull<ChatView>("/api/social/group-chats/guild");
	return <GroupPane id={null} initial={initial} />;
}
