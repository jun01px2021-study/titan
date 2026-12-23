import { ApplyRoute } from "@/components/apply/apply-route";
import { APPLY_PAGE } from "@/config/apply-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(APPLY_PAGE);

export default function ApplyPage() {
	return <ApplyRoute />;
}
