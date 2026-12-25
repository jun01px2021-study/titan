import { safeReturnPage } from "@hype/contracts/return-page";

import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import {
	REPORT_PAGES,
	type ReportType,
	reportPlayerHref,
} from "@/config/report-pages";
import { getMe } from "@/lib/session";

import { BugReportForm, PlayerReportForm } from "./report-forms";
import { Guides } from "./report-guides";
import {
	askedSteamId,
	findReportedPlayer,
	ReportedPlayerNote,
} from "./reported-player";
import { load } from "./server-api";
import { SupportTabs } from "./support-tabs";

/** The player form, about the player of `?player=` when it has one (#2061). */
async function PlayerReport({
	player,
	viewer,
}: {
	player?: string | string[];
	viewer: { id: string; steamId: string | null };
}) {
	const reported = await findReportedPlayer(player, viewer.steamId);
	const about = typeof reported === "string" ? null : reported;
	return (
		<>
			<ReportedPlayerNote reported={reported} />
			<PlayerReportForm
				// Another player is another form, with a draft of its own.
				key={about?.steamId ?? ""}
				name={about?.account?.name || undefined}
				steamId={about?.steamId}
				userId={viewer.id}
			/>
		</>
	);
}

/** One report form on its own page: /support/report/bug or /player. */
export async function ReportFormPage({
	player,
	type,
}: {
	/** `?player=` as it came: checked here, never trusted. */
	player?: string | string[];
	type: ReportType;
}) {
	const page = REPORT_PAGES[type];
	const isPlayer = type === "player";
	// In game this asks for the normal Steam sign-in, as filing one does (#1561).
	const [mine, me] = await Promise.all([load("/api/support/reports"), getMe()]);
	if (!(mine.ok && me)) {
		const steamId = isPlayer ? askedSteamId(player) : undefined;
		// A plain string: a union with the typed routes is too big for the types.
		let here: string = page.path;
		if (steamId) {
			here = reportPlayerHref(steamId);
		}
		return (
			<PageContainer>
				<SupportTabs />
				<PageHeader title={page.title} />
				<SignInRequired
					callbackURL={safeReturnPage(here)}
					description="Sign in with Steam to file a report."
				/>
			</PageContainer>
		);
	}
	return (
		<PageContainer className="max-w-3xl">
			<SupportTabs />
			<BackLink className="mb-3" href="/support/report">
				Reports
			</BackLink>
			<PageHeader description={page.description} title={page.title} />
			<div className="mb-6">
				<Guides identity={isPlayer} />
			</div>
			<div className="rounded-2xl bg-card p-5 md:p-6">
				{isPlayer ? (
					<PlayerReport player={player} viewer={me.user} />
				) : (
					<BugReportForm userId={me.user.id} />
				)}
			</div>
		</PageContainer>
	);
}
