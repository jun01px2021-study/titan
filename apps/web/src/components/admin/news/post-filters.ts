// The filters of the staff blog list, as they sit in the address bar. An empty
// `sort` means newest first.
import type { StaffPostSort } from "@hype/contracts/staff-events-news";

export const POST_FILTER_DEFAULTS = { pinned: "", q: "", sort: "", state: "" };
export type PostFilters = typeof POST_FILTER_DEFAULTS;
export type SetPostFilters = (patch: Partial<PostFilters>) => void;

export const POST_SORT_OPTIONS: { label: string; value: StaffPostSort }[] = [
	{ label: "Newest first", value: "newest" },
	{ label: "Oldest first", value: "oldest" },
	{ label: "Title A to Z", value: "title" },
	{ label: "Most viewed", value: "views" },
];

/** The `sort` of the address as an order of the list; unknown = newest. */
export const postSortOf = (value: string): StaffPostSort =>
	POST_SORT_OPTIONS.find((option) => option.value === value)?.value ?? "newest";
