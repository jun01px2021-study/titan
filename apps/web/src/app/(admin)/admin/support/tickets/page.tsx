import type { Metadata } from "next";

import { AdminTicketsRoute } from "@/components/support/admin-tickets-route";
import { TICKET_QUEUE_PAGES } from "@/config/admin-tab-pages";
import type { PageSearchParams } from "@/lib/search-query";

export const metadata: Metadata = { title: TICKET_QUEUE_PAGES.support.title };

export default function Page({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <AdminTicketsRoute queue="support" searchParams={searchParams} />;
}
