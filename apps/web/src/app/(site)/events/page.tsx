import type { UpdatesFacets, UpdatesPage } from "@hype/contracts/updates";
import type { Metadata } from "next";

import { EventsHome, type EventsView } from "@/components/events/events-home";
import { EventsNav, NewEventButton } from "@/components/events/events-nav";
import type { LiveAndSoon } from "@/components/events/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull, apiGetPublicOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Community events on Titan's Team Fortress 2 servers: what is live right now, what starts next and the history of every past event, grouped by the year it ran.",
	path: "/events",
	title: "Events",
});

export default async function EventsPage({
	searchParams,
}: {
	searchParams: Promise<{ view?: string | string[] }>;
}) {
	const view: EventsView =
		(await searchParams).view === "past" ? "past" : "upcoming";
	const past = view === "past";
	// Each view loads only what it shows: Past the official history, Upcoming the live list.
	const [initial, history, facets] = await Promise.all([
		past ? null : apiGetOrNull<LiveAndSoon>("/api/events").catch(() => null),
		past
			? apiGetPublicOrNull<UpdatesPage>("/api/updates", {
					type: "event",
				}).catch(() => null)
			: null,
		past
			? apiGetPublicOrNull<UpdatesFacets>("/api/updates/facets").catch(
					() => null
				)
			: null,
	]);
	const years = (facets?.typeYears ?? [])
		.filter((t) => t.type === "event")
		.map(({ count, year }) => ({ count, year }));
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: "Events", path: "/events" }])} />
			<EventsNav />
			<PageHeader
				actions={<NewEventButton />}
				description="Community events on titan.tf. Register, add them to your calendar and play."
				title="Events"
			/>
			<EventsHome
				history={history}
				initial={initial}
				view={view}
				years={years}
			/>
		</PageContainer>
	);
}
