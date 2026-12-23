import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { REPORT_PAGES, type ReportType } from "@/config/report-pages";

import { BugReportForm, PlayerReportForm } from "./report-forms";
import { Guides } from "./report-guides";
import { load } from "./server-api";
import { SupportTabs } from "./support-tabs";

/** One report form on its own page: /support/report/bug or /player. */
export async function ReportFormPage({ type }: { type: ReportType }) {
	const page = REPORT_PAGES[type];
	const player = type === "player";
	// In game this asks for the normal Steam sign-in, as filing one does (#1561).
	const mine = await load("/api/support/reports");
	if (!mine.ok) {
		return (
			<PageContainer>
				<SupportTabs />
				<PageHeader title={page.title} />
				<SignInRequired description="Sign in with Steam to file a report." />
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
				<Guides identity={player} />
			</div>
			<div className="rounded-2xl bg-card p-5 md:p-6">
				{player ? <PlayerReportForm /> : <BugReportForm />}
			</div>
		</PageContainer>
	);
}
