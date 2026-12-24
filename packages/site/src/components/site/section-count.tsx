"use client";

import {
	NEWS_TODO,
	type NewsSection,
	type NewsTodoKind,
} from "@hype/contracts/whats-new";

import { RowCount } from "@/components/site/nav-row";
import { useNews } from "@/hooks/use-news";
import { markOfSections } from "@/lib/nav-marks";

/**
 * The sidebar's counter on a tab or link inside a page (#1559): which of the
 * page's views holds the new things. `todo={false}` leaves out what waits,
 * for a view that only has the new ones. `kinds` adds what waits of these kinds
 * in other sections, so one tab never carries two marks (#1869).
 */
export function SectionCount({
	className,
	kinds = [],
	sections,
	todo = true,
}: {
	className?: string;
	kinds?: readonly NewsTodoKind[];
	sections: readonly NewsSection[];
	todo?: boolean;
}) {
	const found = (useNews()?.sections ?? []).flatMap((one) => {
		if (sections.includes(one.id)) {
			return [todo ? one : { ...one, claim: false, todo: [] }];
		}
		const waits = (one.todo ?? []).filter(({ kind }) => kinds.includes(kind));
		return waits.length > 0
			? [{ ...one, claim: true, count: 0, ids: [], todo: waits }]
			: [];
	});
	return <RowCount className={className} {...markOfSections(found)} />;
}

/**
 * The "!" on the tab, link or card where something waits (#1869), until it is
 * done. With `id` it marks one card: the to-do of that id alone.
 */
export function TodoMark({
	className,
	id,
	kinds,
}: {
	className?: string;
	id?: string;
	kinds: readonly NewsTodoKind[];
}) {
	const found = (useNews()?.sections ?? [])
		.flatMap((one) => one.todo ?? [])
		.filter((one) => kinds.includes(one.kind) && (!id || one.id === id));
	return (
		<RowCount
			claim={found.length > 0}
			className={className}
			count={0}
			why={[...new Set(found.map((one) => NEWS_TODO[one.kind].text))]}
		/>
	);
}
