import type { Metadata } from "next";

import { LogBrowser } from "@/components/admin/log-browser";
import { requireAdminRole } from "@/components/admin/require-role";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Staff audit log" };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Staff action audit log (legacy serverlogs). */
export default async function AdminLogsPage({
	searchParams,
}: {
	searchParams: Promise<{ actor?: string }>;
}) {
	await requireAdminRole("admin", "/admin/logs");
	const { actor } = await searchParams;
	return (
		<PageContainer>
			<PageHeader
				description="Every staff action on the site and the servers, who did it and when."
				title="Staff audit log"
			/>
			<LogBrowser actor={actor && OBJECT_ID.test(actor) ? actor : undefined} />
		</PageContainer>
	);
}
