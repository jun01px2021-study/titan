"use client";

import { useState } from "react";

import { filtersFromSearch } from "@/components/market/posts/board-query";
import { PostsBoard } from "@/components/market/posts/posts-board";

/** The titan board, its filters read from the page link once. */
export function TitanBoard({ signedIn }: { signedIn: boolean }) {
	const [filters] = useState(() =>
		filtersFromSearch(
			Object.fromEntries(new URLSearchParams(window.location.search)),
			signedIn
		)
	);
	return <PostsBoard initialFilters={filters} />;
}
