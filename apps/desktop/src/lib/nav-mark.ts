// The counter of a sidebar row (#1559): what is new on its titan.tf page and
// on the rows under it, worked out by the website's own code.
import { NEWS_HREF } from "@hype/contracts/whats-new";
import { type Mark, sumMarks } from "@hype/site/lib/nav-marks";

import type { NavItem } from "./sidebar-items";

const COUNTED: ReadonlySet<string> = new Set(Object.values(NEWS_HREF));

const pageOf = ({ counts, site }: NavItem) => counts ?? site;

/** Whether titan.tf counts what is new on the item's page. */
export function isCounted(item: NavItem) {
	const page = pageOf(item);
	return page !== undefined && COUNTED.has(page);
}

export function markOf(item: NavItem, marks: ReadonlyMap<string, Mark>): Mark {
	const pages = [item, ...(item.children ?? [])].flatMap((row) => {
		const href = pageOf(row);
		return href ? [{ href }] : [];
	});
	return sumMarks(pages, marks);
}
