import { ReportFormPage } from "@/components/support/report-form-page";
import { REPORT_PAGES } from "@/config/report-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	...REPORT_PAGES.player,
	noindex: true,
});

/** `?player=<Steam ID>` fills in who it is about (`reportPlayerHref`). */
export default async function ReportPlayerPage({
	searchParams,
}: {
	searchParams: Promise<{ player?: string | string[] }>;
}) {
	const { player } = await searchParams;
	return <ReportFormPage player={player} type="player" />;
}
