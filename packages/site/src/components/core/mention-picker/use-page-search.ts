"use client";

import type { PageSearchResponse } from "@hype/contracts/page-mention-schemas";
import type { PageHit, PageKind } from "@hype/contracts/page-mentions";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api } from "@/lib/api-client";

import type { MentionSearchState } from "./use-mention-search";

/** Waits this long after a key before it asks the server. */
const DEBOUNCE_MS = 150;
/** The server finds a page from this many letters. */
const PAGE_QUERY_MIN = 2;

/** The pages found of one kind, under its name. */
export interface PageGroup {
	items: PageHit[];
	kind: PageKind;
	title: string;
}

/**
 * The pages a text can mention (#1757), found by name and grouped by kind:
 * all kinds, or only `kind`, which lists its first pages before anything is
 * typed. The server leaves out what the reader may not open. `query` null
 * asks nothing.
 */
export function usePageSearch(
	query: string | null,
	kind?: PageKind
): { groups: PageGroup[]; state: MentionSearchState } {
	const typed = query?.trim() ?? "";
	const term = typed.length < PAGE_QUERY_MIN ? "" : typed;
	const asks = (q: string) => query !== null && Boolean(kind || q);
	const [asked, setAsked] = useState(term);
	useEffect(() => {
		const id = setTimeout(() => setAsked(term), DEBOUNCE_MS);
		return () => clearTimeout(id);
	}, [term]);
	const scope = kind ?? "all";
	const result = useQuery({
		enabled: asks(term) && asks(asked),
		queryFn: ({ signal }) =>
			api.get<PageSearchResponse>(
				"/api/social/mention-search",
				kind ? { kind, q: asked } : { q: asked },
				{ signal }
			),
		// The last list of the same kind stays up while the next one loads.
		placeholderData: (previous, from) =>
			from?.queryKey[1] === scope ? previous : undefined,
		queryKey: ["page-search", scope, asked],
		staleTime: 60_000,
	});
	if (!asks(term)) {
		return { groups: [], state: "hint" };
	}
	const groups = result.data?.groups.filter((g) => g.items.length > 0) ?? [];
	if (groups.length > 0) {
		return { groups, state: "found" };
	}
	if (asked === term && !result.isFetching) {
		return { groups, state: result.isError ? "error" : "none" };
	}
	return { groups, state: "searching" };
}
