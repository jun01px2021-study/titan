import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";

import { SectionCount } from "@/components/site/section-count";

import { BIG_TABS, type BigTab, TAB_HREF, TAB_TITLE } from "./hub-tabs";

/**
 * The colour of each tab: its button, its banner and its contracts. Blue and
 * purple are Daily's and Campaign's (kind-meta.tsx).
 */
export const TAB_COLOR: Record<BigTab, string> = {
	elite: "var(--accent-red)",
	guild: "var(--accent-teal)",
	market: "var(--accent-orange)",
	side: "var(--accent-green)",
};

export const tabVars = (tab: BigTab): CSSProperties =>
	({ "--tab": TAB_COLOR[tab] }) as CSSProperties;

/** How many finished contracts wait on a tab, so it is found from another. */
function ToClaim({ count }: { count: number }) {
	return (
		<span className="inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-success px-1.5 font-bold font-sans text-background text-xs tabular-nums leading-none">
			<span>
				{count}
				<span className="sr-only"> to claim</span>
			</span>
		</span>
	);
}

/**
 * The four big tabs: Market, Side Hustle, Elite and Guild, each its own
 * address, so Back, a shared link and a reload open the same one. Two by two
 * on a phone, where one row has no room for the names.
 */
export function BoardTabs({
	tab,
	toClaim = {},
}: {
	tab: BigTab;
	/** Finished contracts that wait for their claim, by tab. */
	toClaim?: Partial<Record<BigTab, number>>;
}) {
	return (
		<nav aria-label="Contract types">
			<ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-4">
				{BIG_TABS.map((one) => {
					const count = toClaim[one] ?? 0;
					return (
						<li key={one}>
							<Link
								aria-current={one === tab ? "page" : undefined}
								className={cn(
									"flex h-full min-h-12 items-center justify-center gap-2 rounded-2xl border-2 px-2 py-2 text-center font-display font-extrabold text-lg uppercase leading-none outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring sm:min-h-16 lg:text-2xl",
									one === tab
										? "border-(--tab) bg-(--tab)/20"
										: "border-border hover:border-(--tab) hover:bg-(--tab)/10"
								)}
								href={TAB_HREF[one] as Route}
								scroll={false}
								style={tabVars(one)}
							>
								{TAB_TITLE[one]}
								{count > 0 ? <ToClaim count={count} /> : null}
								{one === "guild" && count === 0 ? (
									<SectionCount sections={["guild-contracts"]} />
								) : null}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
