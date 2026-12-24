import { hasRole, type Role } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TicketSettingsForm } from "@/components/admin/commerce/ticket-settings-form";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Ticket rewards" };

/** Ticket rewards: earn rates and the Titan+ price (admin+). */
export default async function TicketSettingsPage() {
	const me = await getMe();
	if (!(me && hasRole(me.user.role as Role, "admin"))) {
		notFound();
	}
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
