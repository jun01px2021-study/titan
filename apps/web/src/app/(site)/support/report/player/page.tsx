import { ReportFormPage } from "@/components/support/report-form-page";
import { REPORT_PAGES } from "@/config/report-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	...REPORT_PAGES.player,
	noindex: true,
});

export default function ReportPlayerPage() {
	return <ReportFormPage type="player" />;
}
