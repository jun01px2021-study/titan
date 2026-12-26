"use client";

import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import type { ReactNode } from "react";

import { useT } from "@/i18n/provider";
import { ApiError } from "@/lib/api-client";

import type { Block } from "./types";

/** "Couldn't load" inside a panel: a filled block with the reason and Retry. */
export function BlockError({
	title,
	error,
	onRetry,
}: {
	/** What failed, a whole sentence: "Couldn't load the price history". */
	title: string;
	error: unknown;
	onRetry: () => void;
}) {
	const t = useT();
	return (
		<div
			className="mx-2 flex flex-col items-center gap-2 rounded-xl bg-muted px-4 py-6 text-center"
			role="alert"
		>
			<p className="font-medium text-sm">{title}</p>
			<p className="text-muted-foreground text-xs">
				{error instanceof ApiError || error instanceof Error
					? error.message
					: t("Please try again.")}
			</p>
			<Button onClick={onRetry} size="sm" variant="outline">
				{t("Retry")}
			</Button>
		</div>
	);
}

/**
 * One block of the item page in every state: rows of skeleton while its first
 * read is on the way, the error with Retry when it failed with nothing to
 * show, otherwise the block (which draws its own empty state).
 */
export function BlockBody<T>({
	block,
	title,
	rows = 3,
	children,
}: {
	block: Block<T>;
	title: string;
	rows?: number;
	children: (data: T) => ReactNode;
}) {
	if (block.data !== undefined) {
		return children(block.data);
	}
	if (block.error) {
		return (
			<BlockError error={block.error} onRetry={block.retry} title={title} />
		);
	}
	return (
		<div aria-busy="true" className="space-y-2 px-4 py-2">
			{Array.from({ length: rows }, (_, n) => `row-${n}`).map((key) => (
				<Skeleton className="h-7" key={key} />
			))}
		</div>
	);
}
