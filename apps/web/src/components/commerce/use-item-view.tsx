"use client";

// A shop item opened inside the window the player is in (#1781), such as a
// picker with a locked look: its card takes the place of the picker's
// content, with Back. Never a window on a window. Its code loads when it is
// first opened.
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";
import { type ReactNode, useRef, useState } from "react";

const ItemView = dynamic(() => import("./item-view").then((m) => m.ItemView), {
	loading: () => (
		<div className="p-4" data-item-view="">
			<Skeleton className="h-64 w-full" />
		</div>
	),
	ssr: false,
});

/**
 * Hides the picker's own parts while an item is open. They stay mounted, so
 * Back finds them as they were, and direct children, so the phone drawer
 * still pins its header and footer.
 */
const ITEM_ONLY =
	"p-4 sm:max-w-2xl [&>*:not([data-item-view],[data-slot=dialog-close],.drawer-grip)]:hidden";

interface ItemViewState {
	/** Forgets the open item, as the window closes. */
	close: () => void;
	/** For the window's DialogContent, last in its `cn`. */
	contentClass: string | undefined;
	/** Takes the shop item's id. */
	open: (itemId: string) => void;
	/** An item is open: leave the window's own DialogHeader out. */
	opened: boolean;
	/** Render once, a direct child of the window's content. */
	view: ReactNode;
}

/** Where the player was in the picker: the button pressed and the scroll. */
interface Place {
	button: HTMLElement;
	scroller: Element | null;
	top: number;
}

/** `sheet`: the window is a BottomSheet, not a DialogContent. */
export function useItemView({
	sheet = false,
}: {
	sheet?: boolean;
} = {}): ItemViewState {
	const [itemId, setItemId] = useState<string | null>(null);
	const place = useRef<Place | null>(null);
	const open = (next: string) => {
		const button = document.activeElement;
		if (button instanceof HTMLElement) {
			const scroller = button.closest('[data-slot="dialog-content"]');
			place.current = { button, scroller, top: scroller?.scrollTop ?? 0 };
		}
		setItemId(next);
	};
	const back = () => {
		const from = place.current;
		place.current = null;
		setItemId(null);
		// Once the picker shows again.
		requestAnimationFrame(() => {
			from?.button.focus({ preventScroll: true });
			from?.scroller?.scrollTo(0, from.top);
		});
	};
	const opened = itemId !== null;
	return {
		close: () => {
			place.current = null;
			setItemId(null);
		},
		contentClass: opened && !sheet ? ITEM_ONLY : undefined,
		open,
		opened,
		view:
			itemId === null ? null : (
				<ItemView
					itemId={itemId}
					onBack={back}
					onSelect={setItemId}
					sheet={sheet}
				/>
			),
	};
}
