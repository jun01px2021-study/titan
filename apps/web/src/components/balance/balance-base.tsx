"use client";

// Around everything that reads a balance list in the browser: the subtitles
// are long, so they load only on a page about them.
import { type BalanceListId, isTextList } from "@hype/contracts/balance/lists";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

const WithSubtitles = dynamic(() =>
	import("./with-subtitles").then((m) => m.WithSubtitles)
);

export function BalanceBase({
	children,
	list,
}: {
	children: ReactNode;
	list: BalanceListId;
}) {
	return isTextList(list) ? (
		<WithSubtitles>{children}</WithSubtitles>
	) : (
		children
	);
}
