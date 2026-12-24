import { Button } from "@hype/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";

import { ChatPrompt } from "@/components/chat/chat-prompt";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Messages" };

/** Nobody picked yet; a phone shows only the list beside this. */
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
	return (
		<ChatPrompt
			action={
				<Button
					nativeButton={false}
					render={<Link href="/profiles" />}
					size="lg"
				>
					Find a player
				</Button>
			}
			text="Only you and the other player can read a conversation."
			title="Pick a player to write to"
		/>
	);
}
