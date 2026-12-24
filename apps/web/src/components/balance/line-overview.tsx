"use client";

// The subtitles of one episode as they are now, below the votes (#1706):
// search them or start a vote from one. The page has the lines of one episode,
// all of them are too many for it.
import type { BalanceListId } from "@hype/contracts/balance/lists";
import { filterByWords } from "@hype/contracts/search-words";
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import type { OverviewWeapon } from "@/lib/balance/overview";
import { countLabel } from "@/lib/format";

import { episodeHref } from "./suggestions/vote-links";
import { OverviewCard } from "./weapon-overview";

const PAGE = 48;

const textOf = ({ name, stats }: OverviewWeapon) =>
	[name, ...stats.map(({ text }) => text)].join(" ");

export function LineOverview({
	episode,
	episodes,
	lines,
	list,
}: {
	episode: string;
	episodes: readonly string[];
	/** Of this episode. */
	lines: readonly OverviewWeapon[];
	list: BalanceListId;
}) {
	const router = useRouter();
	const [search, setSearch] = useState("");
	const [limit, setLimit] = useState(PAGE);
	const shown = filterByWords(lines, useDeferredValue(search), textOf);
	return (
		<section aria-labelledby="subtitles" className="mt-10 space-y-4">
			<div>
				<h2 className="scroll-mt-20 font-semibold text-xl" id="subtitles">
					The subtitles of episode {episode} now
				</h2>
				<p className="text-muted-foreground text-sm" role="status">
					{shown.length === lines.length
						? countLabel(lines.length, "subtitle")
						: `${shown.length} of ${countLabel(lines.length, "subtitle")}`}
				</p>
			</div>
			<div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-2">
				<SearchField
					className="max-sm:basis-full max-sm:[&_input]:h-11"
					label="Search subtitles of this episode"
					onChange={(next) => {
						setSearch(next);
						setLimit(PAGE);
					}}
					placeholder="A few words of the text"
					value={search}
				/>
				<div className="max-sm:flex-1">
					<OptionSelect
						aria-label="Episode"
						className="sm:w-40"
						onValueChange={(next) =>
							router.push(episodeHref(list, next), { scroll: false })
						}
						options={episodes.map((value) => ({
							label: `Episode ${value}`,
							value,
						}))}
						value={episode}
					/>
				</div>
			</div>
			{shown.length === 0 ? (
				<p className="rounded-xl bg-muted/40 p-6 text-center text-sm">
					No subtitle of this episode has these words.
				</p>
			) : null}
			<ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
				{shown.slice(0, limit).map((line) => (
					<OverviewCard key={line.id} list={list} weapon={line} />
				))}
			</ul>
			{shown.length > limit ? (
				<Button
					className="pointer-coarse:h-11 max-sm:h-11"
					onClick={() => setLimit(limit + PAGE)}
					variant="outline"
				>
					Show more
				</Button>
			) : null}
		</section>
	);
}
