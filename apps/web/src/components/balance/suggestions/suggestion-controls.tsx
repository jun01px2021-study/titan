"use client";

// Which suggestions a list shows, kept in the URL (the page is a server
// component that reads it back).
import type {
	BalanceSuggestionSort,
	BalanceSuggestionView,
} from "@hype/contracts/balance/suggestions";
import { OptionSelect } from "@hype/ui/components/option-select";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { RememberedReset } from "@/components/site/remembered-list";

const VIEWS: readonly { label: string; value: BalanceSuggestionView }[] = [
	{ label: "Voting", value: "open" },
	{ label: "Passed", value: "passed" },
	{ label: "Decided", value: "decided" },
];
const SORTS: { label: string; value: BalanceSuggestionSort }[] = [
	{ label: "Newest", value: "new" },
	{ label: "Most votes for", value: "votes" },
];

export function SuggestionControls({
	defaultView,
	pathname,
	sort,
	view,
	weapon,
}: {
	/** The view an address without one shows. */
	defaultView: BalanceSuggestionView;
	pathname: string;
	sort: BalanceSuggestionSort;
	view: BalanceSuggestionView;
	weapon?: string;
}) {
	const router = useRouter();
	const go = (next: {
		sort?: BalanceSuggestionSort;
		view?: BalanceSuggestionView;
	}) => {
		const to = { sort, view, ...next };
		const query = new URLSearchParams({
			...(to.view === defaultView ? {} : { view: to.view }),
			...(to.sort === "new" ? {} : { sort: to.sort }),
			...(weapon ? { weapon } : {}),
		}).toString();
		router.push((query ? `${pathname}?${query}` : pathname) as Route);
	};
	return (
		<div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-2">
			<ToggleGroup
				aria-label="Show"
				onValueChange={(picked) => {
					const [next] = picked as BalanceSuggestionView[];
					if (next) {
						go({ view: next });
					}
				}}
				size="sm"
				value={[view]}
			>
				{VIEWS.map(({ label, value }) => (
					<ToggleGroupItem key={value} value={value}>
						{label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<div className="ml-auto flex flex-wrap items-center gap-2">
				<OptionSelect
					aria-label="Sort"
					className="w-40"
					onValueChange={(next) => go({ sort: next })}
					options={SORTS}
					value={sort}
				/>
				<RememberedReset />
			</div>
		</div>
	);
}
