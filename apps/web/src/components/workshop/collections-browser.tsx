import type {
	CollectionList,
	FeaturedCollections,
} from "@hype/contracts/workshop-social";
import { buttonVariants } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { cn } from "@hype/ui/lib/utils";
import { LibraryIcon, PlusIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { COLLECTIONS_PAGES } from "@/config/workshop-pages";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { countLabel } from "@/lib/format";

import { CollectionsToolbar } from "./collections-toolbar";
import { EndlessCollections } from "./endless-cards";
import { FeaturedCollectionsRow } from "./featured-collections";
import { PageTab } from "./page-tab";

export type SearchParams = Record<string, string | string[] | undefined>;

const SORTS = ["top", "new", "favourites"];
const STEAM_ID64 = /^\d{17}$/;
const PAGE_NUMBER = /^\d{1,5}$/;

/** Only values the API accepts go into the query (a bad link is not an error page). */
function readQuery(params: SearchParams, mine: boolean) {
	const text = (key: string) =>
		typeof params[key] === "string" ? (params[key] as string).trim() : "";
	const query: Record<string, string> = {};
	if (text("search")) {
		query.search = text("search").slice(0, 100);
	}
	if (SORTS.includes(text("sort"))) {
		query.sort = text("sort");
	}
	if (mine) {
		query.scope = "mine";
	} else if (STEAM_ID64.test(text("by"))) {
		query.by = text("by");
	}
	if (PAGE_NUMBER.test(text("page")) && Number(text("page")) >= 1) {
		query.page = text("page");
	}
	return query;
}

/**
 * The list's URL: filters and sort, never the page (the list is endless) nor
 * the scope, which is in the path.
 */
const hrefWith = (path: string, query: Record<string, string>): Route => {
	const qs = new URLSearchParams(query);
	qs.delete("page");
	qs.delete("scope");
	const text = qs.toString();
	return `${path}${text ? `?${text}` : ""}` as Route;
};

function emptyCopy(query: Record<string, string>) {
	if (query.search) {
		return {
			description: "Try fewer or different words.",
			title: `No collection matches "${query.search}"`,
		};
	}
	if (query.scope === "mine") {
		return {
			description:
				"A collection is your own ordered list of workshop submissions. Make one, then add submissions from their pages.",
			title: "You have no collections yet",
		};
	}
	if (query.by) {
		return {
			description: "Their unlisted collections only open by link.",
			title: "This player has no public collections",
		};
	}
	return {
		description:
			"Pick submissions you like, give the list a name, and it shows up here.",
		title: "No collections yet",
	};
}

function descriptionOf(mine: boolean, byName: string | undefined): string {
	if (mine) {
		return COLLECTIONS_PAGES.mine.description;
	}
	return byName
		? `Public collections by ${byName}.`
		: "Lists of workshop submissions, put together by players.";
}

/** The collections list: everyone's, or your own (/workshop/collections/mine). */
export async function CollectionsBrowser({
	mine = false,
	searchParams,
}: {
	mine?: boolean;
	searchParams: Promise<SearchParams>;
}) {
	const query = readQuery(await searchParams, mine);
	const page = mine ? COLLECTIONS_PAGES.mine : COLLECTIONS_PAGES.all;
	const href = hrefWith(page.path, query);
	// The featured row belongs to the plain first page only.
	const plain = !(query.search || query.by || mine || query.page);
	const [list, featured] = await Promise.all([
		apiGetForPage<CollectionList>("/api/workshop/collections", query, {
			callbackURL: href,
		}),
		plain
			? apiGetOrNull<FeaturedCollections>("/api/workshop/collections/featured")
			: Promise.resolve(null),
	]);
	const empty = emptyCopy(query);
	const byName = query.by ? list.items[0]?.author.name : undefined;
	// An old `?page=N` link starts there; the next pages load in the browser.
	const { page: _page, ...filters } = query;
	const { scope: _scope, ...typed } = query;

	return (
		<PageContainer className="max-w-7xl">
			<JsonLd
				data={breadcrumbList([
					{ name: "Workshop", path: "/workshop" },
					{ name: "Collections", path: "/workshop/collections" },
				])}
			/>
			<BackLink className="mb-4" href="/workshop">
				Workshop
			</BackLink>
			<PageHeader
				actions={
					<Link
						className={cn(buttonVariants())}
						href="/workshop/collections/new"
					>
						<PlusIcon />
						New collection
					</Link>
				}
				description={descriptionOf(mine, byName)}
				title={mine ? COLLECTIONS_PAGES.mine.title : "Collections"}
			/>
			<RememberedList
				choices="sort"
				linkedBy="search by scope"
				name="collections"
			>
				<div className="space-y-6">
					<div className="space-y-3">
						<nav aria-label="Whose collections" className="flex gap-1">
							<PageTab active={!mine} page={COLLECTIONS_PAGES.all} />
							<PageTab active={mine} page={COLLECTIONS_PAGES.mine} />
						</nav>
						<CollectionsToolbar query={new URLSearchParams(typed).toString()} />
					</div>
					{featured?.items.length ? (
						<FeaturedCollectionsRow collections={featured.items} />
					) : null}
					{list.items.length === 0 ? (
						<Empty className="rounded-xl bg-tint">
							<EmptyHeader>
								<LibraryIcon className="mx-auto size-8 text-muted-foreground" />
								<EmptyTitle>{empty.title}</EmptyTitle>
								<EmptyDescription>{empty.description}</EmptyDescription>
							</EmptyHeader>
							{query.search || query.by ? null : (
								<EmptyContent>
									<Link
										className={cn(buttonVariants({ size: "sm" }))}
										href="/workshop/collections/new"
									>
										New collection
									</Link>
								</EmptyContent>
							)}
						</Empty>
					) : (
						<EndlessCollections
							eager={!featured?.items.length}
							first={list}
							href={href}
							noun="collections"
							path="/api/workshop/collections"
							query={filters}
						/>
					)}
					<p className="text-muted-foreground text-xs tabular-nums">
						{countLabel(list.total, "collection")}
					</p>
				</div>
			</RememberedList>
		</PageContainer>
	);
}
