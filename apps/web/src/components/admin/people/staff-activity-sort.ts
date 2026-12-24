/** Orders of the staff activity overview. The team is loaded whole, so they run in the browser. */
import {
	STAFF_ACTIVITY_TYPES,
	type StaffActivityMember,
} from "@hype/contracts/staff-activity";

export type SortColumn = "last" | "total";

const ORDERS = [
	{ by: "total", desc: true, label: "Most actions", value: "most" },
	{ by: "total", desc: false, label: "Fewest actions", value: "fewest" },
	{ by: "last", desc: true, label: "Active most recently", value: "recent" },
	{ by: "last", desc: false, label: "Inactive longest", value: "inactive" },
] as const satisfies readonly {
	by: SortColumn;
	desc: boolean;
	label: string;
	value: string;
}[];
export type ActivitySort = (typeof ORDERS)[number]["value"];

export const ACTIVITY_SORT_OPTIONS = ORDERS.map(({ label, value }) => ({
	label,
	value,
}));

const orderOf = (sort: ActivitySort) =>
	ORDERS.find((o) => o.value === sort) ?? ORDERS[0];

/** An order from the address; "most" when it is not one. */
export const activitySortOf = (value: string): ActivitySort =>
	ORDERS.find((o) => o.value === value)?.value ?? "most";

/** What a press on a column's heading does: highest first, then turned around. */
export function toggleSort(sort: ActivitySort, by: SortColumn): ActivitySort {
	const order = orderOf(sort);
	const desc = !(order.by === by && order.desc);
	return ORDERS.find((o) => o.by === by && o.desc === desc)?.value ?? sort;
}

/** `aria-sort` of a column's heading. */
export function sortedBy(
	sort: ActivitySort,
	by: SortColumn
): "ascending" | "descending" | "none" {
	const order = orderOf(sort);
	if (order.by !== by) {
		return "none";
	}
	return order.desc ? "descending" : "ascending";
}

const byName = new Intl.Collator("en", { sensitivity: "base" });

const VALUE: Record<SortColumn, (member: StaffActivityMember) => number> = {
	// Never acted is longer ago than any date.
	last: (m) => (m.lastActionAt ? new Date(m.lastActionAt).getTime() : 0),
	total: (m) => m.total,
};

/** A new array in the chosen order; ties always go by name. */
export function sortActivity(
	members: StaffActivityMember[],
	sort: ActivitySort
): StaffActivityMember[] {
	const { by, desc } = orderOf(sort);
	const amountOf = VALUE[by];
	const sign = desc ? -1 : 1;
	return members.toSorted(
		(a, b) =>
			sign * (amountOf(a) - amountOf(b)) ||
			byName.compare(a.name, b.name) ||
			a.id.localeCompare(b.id)
	);
}

/** The kinds of action somebody did: a kind nobody did is not a column. */
export const usedTypes = (members: StaffActivityMember[]) =>
	STAFF_ACTIVITY_TYPES.filter(({ id }) =>
		members.some((m) => m.actions[id] > 0)
	);
export type UsedTypes = ReturnType<typeof usedTypes>;
