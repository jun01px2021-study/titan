"use client";

import {
	PathnameContext,
	PathParamsContext,
	SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { useSelectedLayoutSegments } from "next/navigation";
import { type ReactNode, useContext, useState } from "react";

import { dialogRouteOf, isConsolePage, slotPath } from "./routes";

/** True while the address is that of the dialog, not of the page behind it. */
export function useIsBehind(): boolean {
	const segments = useSelectedLayoutSegments("modal");
	const pathname = useContext(PathnameContext) ?? "";
	return (
		dialogRouteOf(pathname) !== null &&
		dialogRouteOf(slotPath(segments, isConsolePage(pathname))) !== null
	);
}

/**
 * The page, which stays as it is behind the route dialog (#2015): its
 * `usePathname`, `useSearchParams` and `useParams` keep its own address, so a
 * list with its filters in the address does not lose them while one of its
 * rows is open.
 */
export function PageBehind({ children }: { children: ReactNode }) {
	const pathname = useContext(PathnameContext);
	const search = useContext(SearchParamsContext);
	const params = useContext(PathParamsContext);
	const isBehind = useIsBehind();
	const [own, setOwn] = useState({ params, pathname, search });
	if (
		!isBehind &&
		(own.pathname !== pathname ||
			own.search !== search ||
			own.params !== params)
	) {
		setOwn({ params, pathname, search });
	}
	const shown = isBehind ? own : { params, pathname, search };
	return (
		<PathnameContext.Provider value={shown.pathname}>
			<SearchParamsContext.Provider value={shown.search}>
				<PathParamsContext.Provider value={shown.params}>
					{children}
				</PathParamsContext.Provider>
			</SearchParamsContext.Provider>
		</PathnameContext.Provider>
	);
}
