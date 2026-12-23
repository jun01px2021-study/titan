import type { LfgPartiesResponse } from "@hype/contracts/chat";
import {
	LFG_MODE_OPTIONS,
	LFG_SORT_OPTIONS,
	LFG_VOICE_OPTIONS,
} from "@hype/contracts/chat-lists";
import { pickFilter, pickOption } from "@hype/contracts/list-options";
import { searchWords } from "@hype/contracts/search-words";
import { Button } from "@hype/ui/components/button";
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

import { LfgList } from "@/components/chat/lfg-list";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import {
	ClearListFilters,
	ListFilter,
	ListSort,
	ListToolbar,
} from "@/components/site/list-controls";
import { ListFilters } from "@/components/site/list-filters";
import { ListSearch } from "@/components/site/list-search";
import { NoMatches, SearchSummary } from "@/components/site/list-search-states";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { apiGetForPage } from "@/lib/api";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan parties from the last 6 hours: TF2 players looking for a team, filtered by game mode and voice chat. Join by adding the party leader as a friend on Steam.",
	path: "/servers/parties",
	title: "Parties",
});

const PARTIES_HREF = "/servers/parties";
const NEW_PARTY_HREF = "/servers/parties/new";

const PAGE_SIZE = 50;

/**
 * The list the address asks for: search, sort and filters. The list scrolls
 * on by itself, so an old link's `cursor` is ignored: it starts at the top.
 */
function lfgQuery(params: PageSearchParams) {
	const q = searchQueryOf(params);
	const words = searchWords(q);
	const searching = words.length > 0;
	const sort = pickOption(paramOf(params, "sort"), LFG_SORT_OPTIONS, "newest");
	const mode = pickFilter(paramOf(params, "mode"), LFG_MODE_OPTIONS);
	const voice = pickFilter(paramOf(params, "voice"), LFG_VOICE_OPTIONS);
	// The list as shown (sort, filters and search kept).
	const view = {
		mode,
		q: searching ? q : undefined,
		sort: sort === "newest" ? undefined : sort,
		voice,
	};
	return {
		filtered: Boolean(mode || voice),
		q,
		searching,
		view,
		words,
	};
}

type LfgView = ReturnType<typeof lfgQuery>["view"];

/**
 * The search box, the mode and voice filters (behind a Filters button on a
 * phone) and the sort.
 */
function LfgToolbar({ view }: { view: LfgView }) {
	return (
		<ListToolbar
			search={
				<ListSearch
					label="Search parties"
					placeholder="Search by title, game mode or leader name"
				/>
			}
		>
			<ListFilters params={["mode", "voice"]} showLabel="Show parties">
				<ListFilter
					allLabel="All modes"
					label="Mode"
					options={LFG_MODE_OPTIONS}
					param="mode"
					value={view.mode ?? ""}
				/>
				<ListFilter
					allLabel="Any voice"
					label="Voice"
					options={LFG_VOICE_OPTIONS}
					param="voice"
					value={view.voice ?? ""}
				/>
			</ListFilters>
			<ListSort
				defaultValue="newest"
				options={LFG_SORT_OPTIONS}
				value={view.sort ?? "newest"}
			/>
			<ClearListFilters params={["mode", "voice"]} />
		</ListToolbar>
	);
}

/** No parties at all: start one, or sign in first. */
function NoParties({ signedIn }: { signedIn: boolean }) {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				<EmptyTitle>No parties yet</EmptyTitle>
				<EmptyDescription>
					Start one and it shows here for 6 hours.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				{signedIn ? (
					<Button
						nativeButton={false}
						render={<Link href={NEW_PARTY_HREF} />}
						size="sm"
					>
						<PlusIcon /> Create party
					</Button>
				) : (
					<SteamSignInButton
						callbackURL={NEW_PARTY_HREF}
						label="Sign in to create party"
						size="sm"
					/>
				)}
			</EmptyContent>
		</Empty>
	);
}

export default async function PartiesPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const { filtered, q, searching, view, words } = lfgQuery(await searchParams);
	const [first, me] = await Promise.all([
		apiGetForPage<LfgPartiesResponse>(
			"/api/chat/lfg",
			{ ...view, limit: PAGE_SIZE },
			{ callbackURL: PARTIES_HREF }
		),
		getMe(),
	]);
	const { items, total } = first;
	// One "new party" button per view: the empty state's when there are none.
	const none = items.length === 0 && !(searching || filtered);
	const newParty =
		me && !none ? (
			<Button
				nativeButton={false}
				render={<Link href={NEW_PARTY_HREF} />}
				size="sm"
			>
				<PlusIcon /> New party
			</Button>
		) : null;
	let list = (
		<LfgList first={first} limit={PAGE_SIZE} view={view} words={words} />
	);
	if (items.length === 0) {
		list = none ? (
			<NoParties signedIn={Boolean(me)} />
		) : (
			<NoMatches
				clearHref={PARTIES_HREF}
				query={searching ? q : ""}
				what="parties"
			/>
		);
	}
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Play", path: "/servers" },
					{ name: "Parties", path: "/servers/parties" },
				])}
			/>
			<BackLink href="/servers">Play</BackLink>
			<PageHeader
				actions={newParty}
				description="Parties created in the last 6 hours. Join by adding the leader as a friend on Steam."
				title="Parties"
			/>
			<RememberedList choices="mode voice sort" name="parties">
				<div className="mb-4 space-y-2">
					<LfgToolbar view={view} />
					{total === undefined ? null : (
						<SearchSummary
							clearHref={PARTIES_HREF}
							count={total}
							noun={["party", "parties"]}
							query={q}
						/>
					)}
				</div>
				{list}
			</RememberedList>
		</PageContainer>
	);
}
