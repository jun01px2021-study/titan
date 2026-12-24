import { Button } from "@hype/ui/components/button";
import { SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { Inbox } from "@/components/social/messages/inbox";
import type { InboxPage } from "@/components/social/messages/message-queries";
import { apiGet } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Messages" };

export default async function MessagesPage() {
	const me = await getMe();
	if (!me) {
		return (
			<PageContainer>
				<SignInRequired
					callbackURL="/messages"
					description="Sign in with Steam to read your private messages."
					title="Sign in to see your messages"
				/>
			</PageContainer>
		);
	}
	const initial = await apiGet<InboxPage>("/api/social/messages").catch(
		() => undefined
	);
	return (
		<PageContainer className="max-w-3xl">
			<PageHeader
				actions={
					<Button
						nativeButton={false}
						render={<Link href="/settings/privacy" />}
						size="sm"
						variant="outline"
					>
						<SettingsIcon /> Who can write to me
					</Button>
				}
				description="Private conversations. Only you and the other player can read them."
				title="Messages"
			/>
			<Inbox initial={initial} />
		</PageContainer>
	);
}
