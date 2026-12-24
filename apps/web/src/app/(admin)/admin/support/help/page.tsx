import { hasRole } from "@hype/auth/role-rank";
import {
	byText,
	byValue,
	type ListOption,
	pickOption,
	sortRows,
} from "@hype/contracts/list-options";
import { filterByWords, searchWords } from "@hype/contracts/search-words";
import type {
	ArticleCard,
	HelpCategory,
	Person,
} from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { ListSort, ListToolbar } from "@/components/site/list-controls";
import { ListSearch } from "@/components/site/list-search";
import { NoMatches, SearchSummary } from "@/components/site/list-search-states";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { ReviewTable, TopicManager } from "@/components/support/help-admin";
import { load } from "@/components/support/server-api";
import { StaffDenied } from "@/components/support/staff-denied";
import { apiGet } from "@/lib/api";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Help Articles" };

type Row = ArticleCard & { author: Person; html: string };
const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** What a review search reads: number, title, topic, author name and SteamID. */
const rowText = (a: Row) =>
	[
		`#${a.number}`,
		a.title,
		a.category.name,
		a.author.name,
		a.author.steamId ?? "",
	].join(" ");

type HelpSort = "newest" | "oldest" | "title" | "topic" | "author";

const SORTS: readonly ListOption<HelpSort>[] = [
	{ label: "Newest first", value: "newest" },
	{ label: "Oldest first", value: "oldest" },
	{ label: "Title A to Z", value: "title" },
	{ label: "Topic A to Z", value: "topic" },
	{ label: "Author A to Z", value: "author" },
];

const editedAt = (a: Row) => Date.parse(a.editedAt) || null;

const ORDER = {
	author: byText<Row>((a) => a.author.name),
	// As the server sends them. One player's list has the waiting ones on top.
	newest: () => 0,
	oldest: byValue<Row>(editedAt, true),
	title: byText<Row>((a) => a.title),
	topic: byText<Row>((a) => a.category.name),
};

export default async function AdminHelpPage({
	searchParams,
}: {
	searchParams: Promise<{ q?: string; sort?: string; userId?: string }>;
}) {
	const { q = "", sort: askedSort, userId } = await searchParams;
	const sort = pickOption(askedSort, SORTS, "newest");
	const filter = userId && OBJECT_ID.test(userId) ? userId : undefined;
	const words = searchWords(q);
	const [res, me, cats] = await Promise.all([
		load<{ pending: Row[]; rejected: Row[] }>("/api/support/admin/help", {
			userId: filter,
		}),
		getMe(),
		apiGet<{ items: HelpCategory[] }>("/api/support/help/categories"),
	]);
	if (!res.ok) {
		return (
			<PageContainer>
				<PageHeader title="Help Articles" />
				<StaffDenied status={res.status} />
			</PageContainer>
		);
	}
	const listed = (rows: Row[]) =>
		sortRows(filterByWords(rows, q, rowText), sort, ORDER);
	const pending = listed(res.data.pending);
	const rejected = filter ? [] : listed(res.data.rejected);
	const count = pending.length + rejected.length;
	const clearHref = (
		filter ? `/admin/support/help?userId=${filter}` : "/admin/support/help"
	) as Route;
	return (
		<PageContainer>
			<PageHeader
				actions={
					filter ? (
						<Link
							className={buttonVariants({ size: "sm", variant: "outline" })}
							href="/admin/support/help"
						>
							Clear user filter
						</Link>
					) : null
				}
				description="Player-written articles awaiting review. Review in full on the article page."
				title="Help Articles"
			/>
			<div className="mb-6 space-y-2">
				<ListToolbar
					search={
						<ListSearch
							label="Search help articles"
							placeholder="Search by title, topic, number, author or SteamID"
						/>
					}
				>
					<ListSort defaultValue="newest" options={SORTS} value={sort} />
				</ListToolbar>
				<SearchSummary
					clearHref={clearHref}
					count={count}
					noun={["article", "articles"]}
					query={words.length > 0 ? q : ""}
				/>
			</div>
			{words.length > 0 && count === 0 ? (
				<div className="mb-8">
					<NoMatches clearHref={clearHref} query={q} what="articles" />
				</div>
			) : (
				<>
					<section className="mb-8 space-y-3">
						<h2 className="font-semibold">
							{filter ? "Articles by user" : "Pending"}
						</h2>
						<ReviewTable
							empty={words.length > 0 ? "No match." : "Nothing to review."}
							rows={pending}
							words={words}
						/>
					</section>
					{filter ? null : (
						<section className="mb-8 space-y-3">
							<h2 className="font-semibold">Rejected</h2>
							<ReviewTable
								empty={words.length > 0 ? "No match." : "No rejected articles."}
								rows={rejected}
								words={words}
							/>
						</section>
					)}
				</>
			)}
			{me && hasRole(me.user.role, "admin") ? (
				<section className="space-y-3">
					<h2 className="font-semibold">Topics</h2>
					<TopicManager topics={cats.items} />
				</section>
			) : null}
		</PageContainer>
	);
}
