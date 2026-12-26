import type { ReactNode } from "react";

import { PageHeader } from "@/components/site/page-header";
import { LoadingPart } from "@/components/site/skullet";
import { ScopeBarView } from "@/components/stats/board-scope-bar";
import { LoadingBlock } from "@/components/stats/loading-block";
import { SAMPLE_SCOPE } from "@/components/stats/samples";

const NO_REGIONS = new Map<string, number>();

/**
 * Two layout touches for the skeleton only: the scope chips' row is a real
 * row from `sm` (the page lets it dissolve into the bar with `sm:contents`,
 * which has no box to measure), and the table rows lose their stripes (a
 * stripe drawn under skeleton blocks reads as a half-painted row).
 */
const SHAPE_FIXES =
	"sm:[&_nav>div]:mx-0 sm:[&_nav>div]:flex sm:[&_nav>div]:gap-1.5 sm:[&_nav>div]:overflow-visible sm:[&_nav>div]:p-0 [&_tbody>tr:nth-child(even)]:bg-transparent";

/**
 * A leaderboard while it loads: that board's own header and parts drawn from
 * layout samples, every word and number hidden behind skeleton blocks. Each
 * board has its own loading.tsx with it, in the order of its page, so nothing
 * moves when the board arrives. One file for all of them would also cover
 * /leaderboards, which must send a visitor on before it draws.
 */
export function BoardLoading({
	children,
	id,
}: {
	children: ReactNode;
	/** Skullet remembers the measured shape under this key: one per board. */
	id: string;
}) {
	return (
		<LoadingPart
			className={SHAPE_FIXES}
			id={`leaderboards-${id}`}
			label="Loading the leaderboards"
			loading
		>
			{children}
		</LoadingPart>
	);
}

/** The scope switch of a board, with the regions that always have a chip. */
export function LoadingScope({ basePath }: { basePath: string }) {
	return (
		<ScopeBarView
			basePath={basePath}
			countries={[]}
			regionPlayers={NO_REGIONS}
			scope={SAMPLE_SCOPE}
		/>
	);
}

/** The top three as one block, as tall as the stage (podium-stage.css). */
export function LoadingPodium() {
	return (
		<LoadingBlock className="mb-6 h-[389px] rounded-[1.125rem] sm:h-[585px]" />
	);
}

/** A board that is a header, a scope switch and a table. */
export function ScopedBoardLoading({
	basePath,
	children,
	description,
	id,
	nav,
	title,
}: {
	basePath: string;
	/** What stands under the scope switch. */
	children: ReactNode;
	description: string;
	id: string;
	/** What stands above the scope switch. */
	nav?: ReactNode;
	title: string;
}) {
	return (
		<BoardLoading id={id}>
			<PageHeader description={description} title={title} />
			{nav}
			<LoadingScope basePath={basePath} />
			{children}
		</BoardLoading>
	);
}
