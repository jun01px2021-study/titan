"use client";

// The "Edited" label of a post, comment, forum thread or reply (#908): when it
// was last edited, and a press opens every version. Staff open the same list
// from the admin sheets, for deleted items too. The list is a chunk of its own.
import type { EditTarget } from "@hype/contracts/revisions";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { HistoryIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { TimeAgo } from "./time-ago";

const loadDialog = () => import("./edit-history-dialog");
const EditHistoryDialog = lazy(() =>
	loadDialog().then((m) => ({ default: m.EditHistoryDialog }))
);
const preloadDialog = preloadChunk(loadDialog);

interface Item {
	id: string;
	type: EditTarget;
}

function useHistoryDialog(item: Item) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	return {
		dialog: mounted ? (
			<Suspense fallback={null}>
				<EditHistoryDialog {...item} onOpenChange={setOpen} open={open} />
			</Suspense>
		) : null,
		trigger: {
			"aria-expanded": open,
			"aria-haspopup": "dialog" as const,
			onClick: () => setOpen(true),
			onFocus: preloadDialog,
			onPointerEnter: preloadDialog,
		},
	};
}

export function EditedLabel({
	className,
	date,
	id,
	type,
}: Item & {
	className?: string;
	/** When it was last edited. */
	date: string;
}) {
	const { dialog, trigger } = useHistoryDialog({ id, type });
	return (
		<>
			<button
				{...trigger}
				className={cn(
					"whitespace-nowrap rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
					className
				)}
				data-tap=""
				type="button"
			>
				Edited <TimeAgo date={date} />
			</button>
			{dialog}
		</>
	);
}

/** Staff: the history from an admin sheet, quick fixes included. */
export function EditHistoryButton({ id, type }: Item) {
	const { dialog, trigger } = useHistoryDialog({ id, type });
	return (
		<>
			<Button {...trigger} size="sm" type="button" variant="secondary">
				<HistoryIcon data-icon="inline-start" />
				Edit history
			</Button>
			{dialog}
		</>
	);
}
