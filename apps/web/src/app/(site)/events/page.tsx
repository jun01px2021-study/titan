import type { Metadata } from "next";

import { EventsHome } from "@/components/events/events-home";
import { EventsNav, NewEventButton } from "@/components/events/events-nav";
import type { LiveAndSoon } from "@/components/events/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { EVENTS_PAGES } from "@/config/events-pages";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

const { description, intro, path, title } = EVENTS_PAGES.upcoming;

export const metadata: Metadata = pageMetadata({ description, path, title });

export default async function EventsPage() {
	const initial = await apiGetOrNull<LiveAndSoon>("/api/events").catch(
		() => null
	);
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: title, path }])} />
			<EventsNav />
			<PageHeader
				actions={<NewEventButton />}
				description={intro}
				title={title}
			/>
			<EventsHome initial={initial} view="upcoming" />
		</PageContainer>
	);
}
