import type { EmotesResponse } from "@hype/contracts/chat";
import type { Metadata } from "next";
import { EmotesManager } from "@/components/chat/emotes-manager";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every emote made by Titan players, sorted by popularity and searchable by name or submitter. Use them as :name: in chat, posts and the forum, or favourite them.",
	path: "/emotes",
	title: "Emotes",
});

export default async function EmotesPage() {
	const data = await apiGetForPage<EmotesResponse>(
		"/api/chat/emotes",
		undefined,
		{
			callbackURL: "/emotes",
		}
	);
	const signedIn = data.quota !== null;
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: "Emotes", path: "/emotes" }])} />
			<PageHeader
				actions={
					signedIn ? null : (
						<SteamSignInButton
							callbackURL="/emotes"
							label="Sign in to add emotes"
						/>
					)
				}
				description="Use them anywhere as :name: in chat, posts and the forum."
				title="Emotes"
			/>
			<RememberedList choices="sort" name="emotes">
				<EmotesManager initial={data} signedIn={signedIn} />
			</RememberedList>
		</PageContainer>
	);
}
