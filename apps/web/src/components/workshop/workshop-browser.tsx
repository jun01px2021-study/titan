import { buttonVariants } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { cn } from "@hype/ui/lib/utils";
import { BriefcaseIcon, HammerIcon, PlusIcon, ScaleIcon } from "lucide-react";
import Link from "next/link";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { SectionCount } from "@/components/site/section-count";
import { SectionVisit } from "@/components/site/section-visit";
import { WORKSHOP_PAGES } from "@/config/workshop-pages";
import { apiGet, apiGetPublic } from "@/lib/api";
import { countLabel } from "@/lib/format";

import type { WorkshopFilters, WorkshopList } from "./types";
import { WorkshopSidebar, WorkshopToolbar } from "./workshop-filters";
import { WorkshopGrid } from "./workshop-grid";

export type SearchParams = Record<string, string | string[] | undefined>;

const QUERY_KEYS = [
	"search",
	"types",
	"statuses",
	"scope",
	"items",
	"maps",
	"missionMaps",
	"tiers",
	"waves",
	"rafmod",
	"sort",
] as const;

/** The submissions list: everyone's (/workshop) or your own (/workshop/mine). */
export async function WorkshopBrowser({
	mine = false,
	searchParams,
}: {
	mine?: boolean;
	searchParams: Promise<SearchParams>;
}) {
	const params = await searchParams;
	const query: Record<string, string> = {};
	for (const key of QUERY_KEYS) {
		const value = params[key];
		if (typeof value === "string" && value) {
			query[key] = value;
		}
	}
	if (mine) {
		query.scope = "mine";
	}
	// The list is endless: an old `?page=N` link starts there, nothing writes it.
	const page = typeof params.page === "string" ? params.page : undefined;
	const [list, filters] = await Promise.all([
		apiGet<WorkshopList>("/api/workshop/submissions", { ...query, page }),
		apiGetPublic<WorkshopFilters>(
			"/api/workshop/filters",
			{},
			{ revalidate: 60 }
		),
	]);
	// The filter widgets read the URL from this prop, not useSearchParams():
	// no Suspense boundary that React would reveal late above the grid (CLS).
	const queryString = new URLSearchParams(query).toString();

	return (
		<PageContainer className="max-w-7xl">
			{mine ? (
				<BackLink className="mb-4" href="/workshop">
					Workshop
				</BackLink>
			) : (
				<JsonLd
					data={breadcrumbList([{ name: "Workshop", path: "/workshop" }])}
				/>
			)}
			<PageHeader
				actions={
					<>
						<Link
							className={cn(buttonVariants({ variant: "secondary" }))}
							href="/workshop/contracts"
						>
							<BriefcaseIcon />
							Workshop contracts
						</Link>
						<Link
							className={cn(buttonVariants({ variant: "secondary" }))}
							href="/workshop/balance"
						>
							<ScaleIcon />
							Weapon votes
							<SectionCount sections={["weapon-votes"]} />
						</Link>
						<Link className={cn(buttonVariants())} href="/workshop/new">
							<PlusIcon />
							Submit
						</Link>
					</>
				}
				description={
					mine
						? WORKSHOP_PAGES.mine.description
						: "The future is imagined and built by players, for players."
				}
				title={mine ? WORKSHOP_PAGES.mine.title : WORKSHOP_PAGES.all.title}
			/>
			<RememberedList
				choices="statuses types items maps tiers waves rafmod missionMaps sort"
				linkedBy="search scope"
				name="workshop"
			>
				<div className="grid gap-8 lg:grid-cols-[1fr_220px]">
					<div className="min-w-0 space-y-4">
						<WorkshopToolbar
							filters={filters}
							query={queryString}
							total={list.total}
						/>
						{list.items.length === 0 ? (
							<Empty className="border">
								<EmptyHeader>
									<HammerIcon className="mx-auto size-8 text-muted-foreground" />
									<EmptyTitle>No Submissions</EmptyTitle>
									<EmptyDescription>
										Nothing matches these filters yet.
									</EmptyDescription>
								</EmptyHeader>
							</Empty>
						) : (
							<SectionVisit section={mine ? "workshop" : null}>
								<WorkshopGrid first={list} query={query} />
							</SectionVisit>
						)}
						<p className="text-muted-foreground text-xs tabular-nums">
							{countLabel(list.total, "submission")}
						</p>
					</div>
					<aside className="hidden lg:block">
						<WorkshopSidebar filters={filters} query={queryString} />
					</aside>
				</div>
			</RememberedList>
		</PageContainer>
	);
}
