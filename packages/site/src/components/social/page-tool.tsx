"use client";

import { PlusIcon } from "lucide-react";
import { lazy, type ReactNode, Suspense, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import type { RichEditorHandle } from "@/components/core/rich-editor";

const PagePicker = lazy(() =>
	import("./page-picker").then((m) => ({ default: m.PagePicker }))
);

/**
 * The page picker of a text box (#1757): the picked page goes in at the
 * caret. Render `picker` next to the button that calls `show`.
 */
export function usePageInsert(
	editor: RichEditorHandle | null,
	onOpenChange?: (open: boolean) => void
): { open: boolean; picker: ReactNode; show: () => void } {
	const [open, setOpen] = useState(false);
	const opened = useOpenedOnce(open);
	const change = (next: boolean) => {
		setOpen(next);
		onOpenChange?.(next);
	};
	return {
		open,
		picker: opened ? (
			<Suspense fallback={null}>
				<PagePicker
					onOpenChange={change}
					onPick={(page) => {
						change(false);
						editor?.insertPage(page);
					}}
					open={open}
				/>
			</Suspense>
		) : null,
		show: () => change(true),
	};
}

/** The "+" of the composers: a giveaway, a contract, an item for sale. */
export function PageTool({
	className,
	editor,
	iconClassName,
	onOpenChange,
}: {
	className?: string;
	editor: RichEditorHandle | null;
	iconClassName?: string;
	onOpenChange?: (open: boolean) => void;
}) {
	const pages = usePageInsert(editor, onOpenChange);
	return (
		<>
			<button
				aria-expanded={pages.open}
				aria-haspopup="dialog"
				aria-label="Add a page"
				className={className}
				onClick={pages.show}
				// Keep the caret in the text while the tool is pressed.
				onMouseDown={(event) => event.preventDefault()}
				title="Add a page"
				type="button"
			>
				<PlusIcon aria-hidden="true" className={iconClassName} />
			</button>
			{pages.picker}
		</>
	);
}
