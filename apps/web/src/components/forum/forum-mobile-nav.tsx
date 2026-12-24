"use client";

import { OptionSelect } from "@hype/ui/components/option-select";
import { PlusIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { SectionCount } from "@/components/site/section-count";
import { SubNav } from "@/components/site/sub-nav";
import { FORUM_FEEDS, type ForumTab, feedHref } from "@/config/forum-pages";
import { VOTES_PAGES } from "@/config/workshop-pages";

import { FEED_ITEMS } from "./forum-nav";
import { categoryHref } from "./tag-pill";
import type { Category } from "./types";

const ALL = "all";

/** The forum's feeds and votes below `lg`: the SubNav above the title. */
export function ForumFeedSubNav({
	activeFeed,
	activeCategory,
}: {
	activeFeed: ForumTab;
	activeCategory: string | null;
}) {
	return (
		<SubNav
			className="lg:hidden"
			items={[
				...FEED_ITEMS.map(({ feed }) => ({
					active: activeFeed === feed,
					href: feedHref(feed, activeCategory),
					title: FORUM_FEEDS[feed].label,
				})),
				{
					active: activeFeed === "votes",
					href: VOTES_PAGES.all.path,
					title: (
						<>
							Votes
							<SectionCount sections={["votes"]} />
						</>
					),
				},
			]}
			label="Forum feeds"
		/>
	);
}

/**
 * The rest of the forum navigation below `lg`: a tag select and a New
 * Thread button, so threads are visible without scrolling past the full nav.
 */
export function ForumMobileNav({
	activeCategory,
	categories,
}: {
	activeCategory: string | null;
	categories: Category[];
}) {
	const router = useRouter();
	const tagItems = [
		{ label: "All tags", value: ALL },
		...categories.map((c) => ({ label: c.name, value: c.id })),
	];
	return (
		<nav aria-label="Forum tags" className="mb-4 flex gap-2 lg:hidden">
			<div className="min-w-0 flex-1">
				<OptionSelect
					aria-label="Tag"
					onValueChange={(value) => {
						router.push(
							(value === ALL
								? "/forum"
								: (categoryHref(value) as string)) as Route
						);
					}}
					options={tagItems}
					value={activeCategory ?? ALL}
				/>
			</div>
			<Link
				aria-label="New Thread"
				className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 font-medium text-primary-foreground text-sm"
				href={"/forum/new" as Route}
			>
				<PlusIcon className="size-4" />
				New
			</Link>
		</nav>
	);
}
