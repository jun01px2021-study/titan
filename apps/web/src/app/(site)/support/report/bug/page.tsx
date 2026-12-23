import { ReportFormPage } from "@/components/support/report-form-page";
import { REPORT_PAGES } from "@/config/report-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
	...REPORT_PAGES.bug,
	noindex: true,
});

export default function ReportBugPage() {
	return <ReportFormPage type="bug" />;
}
