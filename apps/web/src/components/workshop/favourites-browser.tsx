import type {
	CollectionList,
	FavouriteSubmissionList,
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
import { StarIcon } from "lucide-react";
import Link from "next/link";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { FAVOURITES_PAGES, type FavouritesTab } from "@/config/workshop-pages";
import { apiGetForPage } from "@/lib/api";
import { countLabel } from "@/lib/format";

import { EndlessCollections, EndlessSubmissions } from "./endless-cards";
import { PageTab } from "./page-tab";

export type SearchParams = Record<string, string | string[] | undefined>;

const PAGE_NUMBER = /^\d{1,5}$/;
const SUBMISSIONS_PATH = "/api/workshop/favourites/submissions";
const COLLECTIONS_PATH = "/api/workshop/favourites/collections";

function Nothing({ collections }: { collections: boolean }) {
	return (
		<Empty className="rounded-xl bg-tint">
			<EmptyHeader>
				<StarIcon className="mx-auto size-8 text-muted-foreground" />
				<EmptyTitle>
					{collections ? "No favourite collections yet" : "No favourites yet"}
				</EmptyTitle>
				<EmptyDescription>
					{collections
						? "Open a collection and press Favourite. It is kept here, newest first."
						: "Press the star on a submission to keep it here, newest first."}
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Link
					className={cn(buttonVariants({ size: "sm" }))}
					href={collections ? "/workshop/collections" : "/workshop"}
				>
					{collections ? "Browse collections" : "Browse the workshop"}
				</Link>
			</EmptyContent>
		</Empty>
	);
}

/** What the signed-in player starred: submissions or collections. */
export async function FavouritesBrowser({
	searchParams,
	tab,
}: {
	searchParams: Promise<SearchParams>;
	tab: FavouritesTab;
}) {
	const params = await searchParams;
	const collections = tab === "collections";
	const { description, path, title } = FAVOURITES_PAGES[tab];
	const rawPage = typeof params.page === "string" ? params.page : "";
	const page = PAGE_NUMBER.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
	const options = { callbackURL: path };
	const [submissionList, collectionList] = await Promise.all([
		collections
			? null
			: apiGetForPage<FavouriteSubmissionList>(
					SUBMISSIONS_PATH,
					{ page },
					options
				),
		collections
			? apiGetForPage<CollectionList>(COLLECTIONS_PATH, { page }, options)
			: null,
	]);
	const list = submissionList ?? collectionList;
	return (
		<PageContainer className="max-w-7xl">
			<BackLink className="mb-4" href="/workshop">
				Workshop
			</BackLink>
			<PageHeader description={description} title={title} />
			<div className="space-y-4">
				<nav aria-label="Kind of favourite" className="flex gap-1">
					<PageTab active={!collections} page={FAVOURITES_PAGES.submissions} />
					<PageTab active={collections} page={FAVOURITES_PAGES.collections} />
				</nav>
				{list?.total === 0 ? <Nothing collections={collections} /> : null}
				{submissionList?.items.length ? (
					<EndlessSubmissions
						first={submissionList}
						href={path}
						noun="favourites"
						path={SUBMISSIONS_PATH}
						query={{}}
					/>
				) : null}
				{collectionList?.items.length ? (
					<EndlessCollections
						first={collectionList}
						href={path}
						noun="favourites"
						path={COLLECTIONS_PATH}
						query={{}}
					/>
				) : null}
				{list ? (
					<p className="text-muted-foreground text-xs tabular-nums">
						{countLabel(list.total, "favourite")}
					</p>
				) : null}
			</div>
		</PageContainer>
	);
}
