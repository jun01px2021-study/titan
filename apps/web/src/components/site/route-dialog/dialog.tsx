"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { XIcon } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";

import { type DialogGuard, RouteDialogContext } from "./context";
import { DIALOG_LOOKS } from "./looks";
import type { DialogRoute } from "./routes";

/**
 * A page inside it has no "back" link and no margins of its own, and a smaller
 * title. `--dialog-inset` is the room at the sides of all of it. `--page-top`
 * and `--dialog-top` are where its sticky parts stop: under the header.
 */
const PAGE_INSIDE =
	"px-(--dialog-inset) **:data-[slot=back-link]:hidden **:data-page:max-w-none **:data-page:px-0 **:data-page:pb-0 **:data-[slot=page-title]:text-[1.75rem]";

/** Its frame on every page; host.tsx decides what it shows and when. */
export function RouteDialog({
	children,
	close,
	guard,
	isOpen,
	isPending,
	onAnswer,
	onClose,
	onClosed,
	path,
	question,
	route,
}: {
	/** The page, once it is there. */
	children: ReactNode;
	close: (options?: { refresh?: boolean }) => void;
	guard: RefObject<DialogGuard>;
	isOpen: boolean;
	/** The page is on its way. */
	isPending: boolean;
	/** The answer to `question`: true to drop the draft. */
	onAnswer: (discards: boolean) => void;
	/** The X, Escape, the backdrop or the drawer's handle. */
	onClose: () => void;
	/** It is off the screen. */
	onClosed: () => void;
	path: string;
	/** Asks whether the draft in it may go. */
	question: boolean;
	route: DialogRoute;
}) {
	const { Skeleton, title, width } = DIALOG_LOOKS[route];
	const popup = useRef<HTMLDivElement>(null);
	const at = useRef(path);
	useEffect(() => {
		if (at.current !== path) {
			at.current = path;
			// The link that was pressed is gone with the page it was in.
			popup.current?.scrollTo(0, 0);
			popup.current?.focus({ preventScroll: true });
		}
	}, [path]);
	const skeleton = (
		<div aria-busy="true">
			<Skeleton />
		</div>
	);
	const body = isPending ? skeleton : children;
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			onOpenChangeComplete={(next) => {
				if (!next) {
					onClosed();
				}
			}}
			open={isOpen}
		>
			<DialogContent
				// The header and the body take the inset, not this box: the header
				// covers what scrolls under it from edge to edge.
				className={cn(
					"block px-0 pt-0 pb-4 [--composer-bottom:0rem] [--dialog-inset:1rem] [--dialog-top:3rem] [--page-top:3.5rem] md:pb-6 md:[--dialog-inset:1.5rem]",
					width
				)}
				data-route-dialog=""
				ref={popup}
				showCloseButton={false}
			>
				<div
					className="mb-1 flex items-center justify-between gap-2 bg-popover px-(--dialog-inset) pt-3 pb-2 md:sticky md:top-0 md:z-30"
					data-slot="dialog-header"
				>
					<DialogTitle>{title}</DialogTitle>
					<DialogClose render={<Button size="icon-sm" variant="ghost" />}>
						<XIcon />
						<span className="sr-only">Close</span>
					</DialogClose>
				</div>
				<div className={PAGE_INSIDE}>
					<RouteDialogContext.Provider value={{ close, guard, skeleton }}>
						{body}
					</RouteDialogContext.Provider>
				</div>
				<ConfirmDialog
					confirmLabel="Discard"
					description="What you wrote here is not sent and will be gone."
					destructive
					onConfirm={() => onAnswer(true)}
					onOpenChange={(next) => {
						if (!next) {
							onAnswer(false);
						}
					}}
					open={question}
					title="Discard your changes?"
				/>
			</DialogContent>
		</Dialog>
	);
}
