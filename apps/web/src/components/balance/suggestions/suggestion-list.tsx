import type {
	BalanceSuggestion,
	BalanceSuggestionPage,
	BalanceSuggestionSort,
	BalanceSuggestionView,
} from "@hype/contracts/balance/suggestions";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { ScaleIcon } from "lucide-react";
import type { Route } from "next";
import type { ReactNode } from "react";

import { RememberedList } from "@/components/site/remembered-list";
import { PageLinks } from "@/components/support/page-links";

import { SuggestionControls } from "./suggestion-controls";

export interface SuggestionQuery {
	page: number;
	sort: BalanceSuggestionSort;
	view: BalanceSuggestionView;
	weapon?: string;
}

const EMPTY: Record<BalanceSuggestionView, string> = {
	decided: "No vote is decided yet.",
	open: "Nobody has a weapon change open to votes right now.",
	passed: "No change waits for staff right now.",
};

const PAGE_NUMBER = /^[1-9]\d{0,4}$/;

/** The list's part of an address; anything else in it is left out. */
export function suggestionQuery(
	params: Record<string, string | string[] | undefined>,
	defaultView: BalanceSuggestionView
): SuggestionQuery {
	const { page, sort, view, weapon } = params;
	return {
		page: typeof page === "string" && PAGE_NUMBER.test(page) ? Number(page) : 1,
		sort: sort === "votes" ? "votes" : "new",
		view:
			view === "open" || view === "passed" || view === "decided"
				? view
				: defaultView,
		...(typeof weapon === "string" && weapon && weapon.length <= 63
			? { weapon }
			: {}),
	};
}

/** Suggestions with their controls and page links, for players and staff. */
export function SuggestionList({
	children,
	defaultView,
	name,
	pathname,
	query,
	result,
}: {
	/** One card. */
	children: (suggestion: BalanceSuggestion) => ReactNode;
	defaultView: BalanceSuggestionView;
	/** Unique on the site: what the view is remembered under. */
	name: string;
	pathname: string;
	query: SuggestionQuery;
	result: BalanceSuggestionPage;
}) {
	const { sort, view, weapon } = query;
	return (
		<RememberedList choices="view sort" linkedBy="weapon page" name={name}>
			<div className="space-y-4">
				<SuggestionControls
					defaultView={defaultView}
					pathname={pathname}
					sort={sort}
					view={view}
					weapon={weapon}
				/>
				{result.items.length === 0 ? (
					<Empty className="rounded-xl bg-muted/40">
						<EmptyHeader>
							<ScaleIcon className="mx-auto size-8 text-muted-foreground" />
							<EmptyTitle>Nothing here</EmptyTitle>
							<EmptyDescription>{EMPTY[view]}</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : (
					<ul className="grid items-start gap-3 lg:grid-cols-2">
						{result.items.map(children)}
					</ul>
				)}
				<PageLinks
					page={result.page}
					pages={result.pages}
					pathname={pathname as Route}
					query={{ sort, view, weapon }}
				/>
			</div>
		</RememberedList>
	);
}
