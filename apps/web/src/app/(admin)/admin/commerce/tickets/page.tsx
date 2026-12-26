import type { Metadata } from "next";

import { TicketSettingsForm } from "@/components/admin/commerce/ticket-settings-form";
import { requireAdminRole } from "@/components/admin/require-role";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";

export const metadata: Metadata = { title: "Ticket rewards" };

/** Ticket rewards: earn rates and the Titan+ price (admin+). */
export default async function TicketSettingsPage() {
	await requireAdminRole("admin", "/admin/commerce/tickets");
	return (
		<PageContainer>
			<PageHeader
				description="Players earn tickets for reports and Workshop items, and spend them on Titan+."
				title="Ticket rewards"
			/>
			<AdminSettingsSearch>
				<TicketSettingsForm />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
