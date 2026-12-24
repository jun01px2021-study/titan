// The Guild tab (#1655): the contracts the player's guild picked this week,
// with the same cards, pick and pin as the guild page (/guilds/[tag]).
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import type { GuildContractWeek } from "@hype/contracts/guild-contracts";
import type { MyGuilds } from "@hype/contracts/guilds";
import type { Metadata } from "next";

import { BoardTabs } from "@/components/contracts-hub/board-tabs";
import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { GuildPicks } from "@/components/contracts-hub/guild-picks";
import { GuildTab, NoGuildTab } from "@/components/contracts-hub/guild-tab";
import { claimCounts } from "@/components/contracts-hub/hub-board";
import { TAB_HREF, TAB_LINE } from "@/components/contracts-hub/hub-tabs";
import { YourContractsLive } from "@/components/contracts-hub/your-contracts-live";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description: TAB_LINE.guild,
	path: TAB_HREF.guild,
	title: "Guild contracts",
});

const MINUTE_MS = 60_000;
const BACK = { callbackURL: TAB_HREF.guild };

/** The signed-in player's guild and its picks, or the way to a guild. */
async function OwnGuildContracts({ hub }: { hub: ContractsHub }) {
	const { invites, membership } = await apiGetForPage<MyGuilds>(
		"/api/guilds/me",
		undefined,
		BACK
	);
	// One clock for the server render and the browser (whole minutes).
	const nowMs = Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
	if (!membership) {
		return (
			<>
				<NoGuildTab invites={invites.length} />
				<GuildPicks initial={hub} nowMs={nowMs} />
			</>
		);
	}
	const { guild } = membership;
	const week = await apiGetForPage<GuildContractWeek>(
		`/api/guilds/${encodeURIComponent(guild.tag)}/contracts`,
		undefined,
		BACK
	);
	return <GuildTab guild={guild} hub={hub} nowMs={nowMs} week={week} />;
}

export default async function GuildContractsPage() {
	const me = await getMe();
	const hub = me
		? await apiGetForPage<ContractsHub>("/api/progression/hub", undefined, BACK)
		: null;
	return (
		<PageContainer>
			<ContractsHeader tab="guild" />
			{/* Right under the header, like HubTab: the tabs stay put from one to the next. */}
			<div className="space-y-6">
				{hub ? <YourContractsLive initial={hub} /> : null}
				<BoardTabs
					tab="guild"
					toClaim={hub ? claimCounts(hub, Date.parse(hub.now)) : undefined}
				/>
				{hub ? (
					<OwnGuildContracts hub={hub} />
				) : (
					<SignInRequired
						callbackURL={TAB_HREF.guild}
						description="See the contracts your guild picked this week and your own progress."
						title="Sign in to see your guild's contracts"
					/>
				)}
			</div>
		</PageContainer>
	);
}
