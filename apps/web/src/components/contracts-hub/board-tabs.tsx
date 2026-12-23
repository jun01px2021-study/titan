import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";

import { BOARD_TABS, type BoardTab, TAB_HREF, TAB_TITLE } from "./hub-tabs";

/** The colour of each tab: its button, its banner and its contracts. */
export const TAB_COLOR: Record<BoardTab, string> = {
	elite: "var(--accent-red)",
	market: "var(--accent-orange)",
	side: "var(--accent-green)",
};

export const tabVars = (tab: BoardTab): CSSProperties =>
	({ "--tab": TAB_COLOR[tab] }) as CSSProperties;

/**
 * The three big tabs of the board: Market, Side Hustle and Elite Class, each
 * its own address, so Back, a shared link and a reload open the same one.
 */
export function BoardTabs({ tab }: { tab: BoardTab }) {
	return (
		<nav aria-label="Contract market">
			<ul className="grid grid-cols-3 gap-2 sm:gap-4">
				{BOARD_TABS.map((one) => (
					<li key={one}>
						<Link
							aria-current={one === tab ? "page" : undefined}
							className={cn(
								"flex h-full min-h-12 items-center justify-center rounded-2xl border-2 px-2 py-2 text-center font-display font-extrabold text-base uppercase leading-none outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring sm:min-h-16 sm:text-2xl",
								one === tab
									? "border-(--tab) bg-(--tab)/20"
									: "border-border hover:border-(--tab) hover:bg-(--tab)/10"
							)}
							href={TAB_HREF[one] as Route}
							scroll={false}
							style={tabVars(one)}
						>
							{TAB_TITLE[one]}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
