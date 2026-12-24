import { pickFilter } from "@hype/contracts/list-options";
import { searchWords } from "@hype/contracts/search-words";
import {
	PUBLIC_TOPIC_CATEGORIES,
	type TopicList,
} from "@hype/contracts/support-topics";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import {
	ClearListFilters,
	ListFilter,
	ListToolbar,
} from "@/components/site/list-controls";
import { ListFilters } from "@/components/site/list-filters";
import { ListSearch } from "@/components/site/list-search";
import { NoMatches, SearchSummary } from "@/components/site/list-search-states";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { pageParam } from "@/components/support/page-links";
import { SupportTabs } from "@/components/support/support-tabs";
import { PublicTopicList } from "@/components/support/topic-list";
import { apiGetForPage } from "@/lib/api";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Questions Titan players asked support and made public: read the answers, search them and help other TF2 players.",
	path: "/support/topics",
	title: "Public support topics",
});

const TOPICS_HREF = "/support/topics";
const PAGE_SIZE = 25;
const CATEGORY_OPTIONS = PUBLIC_TOPIC_CATEGORIES.map((category) => ({
	label: category,
	value: category,
}));

/** No public topics at all yet: a ticket can become the first. */
function NoTopics() {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>No public topics yet</EmptyTitle>
				<EmptyDescription>
					Open a ticket and choose that everyone can read it.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Link
					className={buttonVariants({ size: "sm", variant: "outline" })}
					href="/tickets/new"
				>
					Open a ticket
				</Link>
			</EmptyContent>
		</Empty>
	);
}

/** Support tickets their owners made public (#166). */
export default async function SupportTopicsPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const params = await searchParams;
	const q = searchQueryOf(params);
	const searching = searchWords(q).length > 0;
	const category = pickFilter(paramOf(params, "category"), CATEGORY_OPTIONS);
	const view = { category, q: searching ? q : undefined };
	// The list scrolls on by itself; a ?page= link (no script) starts there.
	const first = await apiGetForPage<TopicList>("/api/support/topics", {
		...view,
		limit: PAGE_SIZE,
		page: pageParam(paramOf(params, "page")),
	});
	const empty = first.items.length === 0;
	const none = empty && !(searching || category);
	let list = <PublicTopicList first={first} limit={PAGE_SIZE} view={view} />;
	if (empty) {
		list = none ? (
			<NoTopics />
		) : (
			<NoMatches
				clearHref={TOPICS_HREF}
				query={searching ? q : ""}
				what="topics"
			/>
		);
	}
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Support", path: "/support" },
					{ name: "Public topics", path: TOPICS_HREF },
				])}
			/>
			<SupportTabs />
			<PageHeader
				actions={
					none ? null : (
						<Link
							className={buttonVariants({ size: "sm" })}
							href="/tickets/new"
						>
							<PlusIcon /> New ticket
						</Link>
					)
				}
				description="Tickets that players made public. Read the answers, or help with a comment."
				title="Public topics"
			/>
			<RememberedList choices="category" name="support-topics">
				{none ? null : (
					<div className="mb-4 space-y-2">
						<ListToolbar
							search={
								<ListSearch
									label="Search public topics"
									placeholder="Search by title, message or number"
								/>
							}
						>
							<ListFilters params={["category"]} showLabel="Show topics">
								<ListFilter
									allLabel="All categories"
									label="Category"
									options={CATEGORY_OPTIONS}
									param="category"
									value={category ?? ""}
								/>
							</ListFilters>
							<ClearListFilters params={["category"]} />
						</ListToolbar>
						<SearchSummary
							clearHref={TOPICS_HREF}
							count={first.total}
							noun={["topic", "topics"]}
							query={searching ? q : ""}
						/>
					</div>
				)}
				{list}
			</RememberedList>
		</PageContainer>
	);
}
