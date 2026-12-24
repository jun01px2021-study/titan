import { searchWords } from "@hype/contracts/search-words";
import type { UpdatesFacets, UpdatesPage } from "@hype/contracts/updates";
import {
	UPDATE_TYPE_PATHS,
	type UpdateType,
} from "@hype/contracts/updates-limits";
import { Button } from "@hype/ui/components/button";
import { RssIcon } from "lucide-react";
import type { Metadata } from "next";

import { AdSlot } from "@/components/ads/ad-slot";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { SectionVisit } from "@/components/site/section-visit";
import { UPDATES_PAGES } from "@/config/updates-pages";
import { apiGetPublic } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { HubDrafts, HubEditorActions } from "./hub-editor-actions";
import {
	hubHref,
	hubQuery,
	oldestFirst,
	type RawHubParams,
	readHubParams,
} from "./hub-params";
import { HubResults } from "./hub-results";
import { ReleasesNotice } from "./releases-notice";

export interface HubPageProps {
	searchParams: Promise<RawHubParams>;
}

/** Patch notes before 2.1 were published in the Steam group discussions. */
const OLDER_PATCHES_URL =
	"https://steamcommunity.com/groups/titantf/discussions";

/** The feed of what the hub shows: blog posts and patch notes have their own. */
function feedOf(type: UpdateType | undefined) {
	if (type === "blog") {
		return { href: "/api/social/rss/blogs", label: "RSS feed of blog posts" };
	}
	if (type === "patch") {
		return {
			href: "/api/social/rss/patches",
			label: "RSS feed of patch notes",
		};
	}
	return { href: "/updates/rss.xml", label: "RSS feed of updates" };
}

/** The metadata of a hub page: `type`'s, or the whole timeline's. */
export async function hubMetadata(
	{ searchParams }: HubPageProps,
	type?: UpdateType
): Promise<Metadata> {
	const params = readHubParams(await searchParams, type);
	const { seo, title } = UPDATES_PAGES[type ?? "all"];
	// A year or page has an address of its own; a search or the list the other
	// way round is not indexed.
	const base = pageMetadata({
		description: seo,
		noindex: Boolean(params.q) || oldestFirst(params),
		path: hubHref({ ...params, q: "" }),
		title,
	});
	return {
		...base,
		alternates: {
			...base.alternates,
			types: { "application/rss+xml": feedOf(type).href },
		},
		...(params.page > 1 ? { title: `${title} (page ${params.page})` } : {}),
	};
}

/**
 * The Updates hub: the whole timeline, or one type's page (/updates/patches).
 * Each has its own route file under app/(site)/updates/(hub).
 */
export async function UpdatesHub({
	searchParams,
	type,
}: HubPageProps & { type?: UpdateType }) {
	const params = readHubParams(await searchParams, type);
	const [data, facets] = await Promise.all([
		apiGetPublic<UpdatesPage>("/api/updates", hubQuery(params)),
		apiGetPublic<UpdatesFacets>("/api/updates/facets"),
	]);
	const oldest = facets.years.at(-1)?.year;
	const feed = feedOf(type);
	const { description, title } = UPDATES_PAGES[type ?? "all"];
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: UPDATES_PAGES.all.title, path: "/updates" },
					...(type ? [{ name: title, path: UPDATE_TYPE_PATHS[type] }] : []),
				])}
			/>
			<PageHeader
				actions={
					<>
						{type === "patch" ? (
							<Button
								nativeButton={false}
								render={
									<a
										aria-label="Patch notes before 2.1"
										href={OLDER_PATCHES_URL}
										rel="noopener noreferrer"
										target="_blank"
									/>
								}
								size="sm"
								variant="outline"
							>
								Before 2.1
							</Button>
						) : null}
						<Button
							nativeButton={false}
							render={<a aria-label={feed.label} href={feed.href} />}
							size="sm"
							variant="ghost"
						>
							<RssIcon /> RSS
						</Button>
						{type === "blog" ? <HubEditorActions /> : null}
					</>
				}
				description={
					oldest && !type
						? `Every titan.tf update since ${oldest}: Steam group announcements, blog posts, patch notes, events and promos.`
						: description
				}
				title={title}
			/>
			{type === "blog" ? <HubDrafts /> : null}
			{type === "patch" ? <ReleasesNotice className="mb-6" /> : null}
			<RememberedList choices="sort year" name="updates">
				<SectionVisit section={type ? null : "updates"}>
					<HubResults
						data={data}
						facets={facets}
						params={params}
						words={searchWords(params.q)}
					/>
				</SectionVisit>
			</RememberedList>
			<AdSlot />
		</PageContainer>
	);
}
