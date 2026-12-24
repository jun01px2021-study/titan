"use client";

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

/**
 * ItemPreview for dialogs, loaded when Preview is pressed: the pages that
 * open them (the profile with its inventory) stay within their first-load
 * budget.
 */
export const LazyItemPreview = dynamic(
	() => import("./item-preview").then((m) => m.ItemPreview),
	{
		loading: () => <Skeleton className="mx-auto h-24 w-full rounded-lg" />,
		ssr: false,
	}
);

/** Module level, so it runs once, when the preview opens. */
const bringIntoView = (node: HTMLDivElement | null) => {
	node?.scrollIntoView({ block: "nearest" });
};

/**
 * The preview in an item's window. Preview sits below the text, so on a phone
 * the window is scrolled down when it is pressed: it scrolls back up to show
 * the preview. The window can be a flex column, where a preview that hides its
 * overflow would shrink to a strip.
 */
export function WindowItemPreview({
	item,
}: Pick<ComponentProps<typeof LazyItemPreview>, "item">) {
	return (
		<div className="min-w-0 shrink-0 scroll-mt-16" ref={bringIntoView}>
			<LazyItemPreview item={item} />
		</div>
	);
}
