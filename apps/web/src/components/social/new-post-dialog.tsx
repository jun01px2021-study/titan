"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useRef } from "react";

import { Composer, type GuestbookTarget } from "@/components/social/composer";

/**
 * The post composer over any page (#1552), opened by the plus button. Closing
 * it posts nothing and keeps the text, so a tap beside it loses no draft.
 * With `guestbook` it writes in that player's guestbook.
 */
export function NewPostDialog({
	guestbook,
	onOpenChange,
	open,
}: {
	guestbook: GuestbookTarget | null;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const queryClient = useQueryClient();
	// One draft for the feed and one for each guestbook.
	const drafts = useRef(new Map<string, string>());
	const place = guestbook?.steamId ?? "feed";
	const close = () => {
		drafts.current.delete(place);
		onOpenChange(false);
	};
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			{/* No padding of its own: the composer brings it. The text scrolls
			    between the header and the bottom row (on a phone the drawer
			    does, and both stay pinned). */}
			<DialogContent
				className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]"
				showCloseButton={false}
			>
				<DialogHeader className="z-10 flex-row items-center px-4 sm:pt-3">
					<DialogClose
						render={
							<Button
								aria-label="Close"
								// The cross stands over the picture's left edge.
								className="-ml-1.5"
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<XIcon />
					</DialogClose>
					<DialogTitle className="sr-only">
						{guestbook ? `Write in ${guestbook.name}'s guestbook` : "New post"}
					</DialogTitle>
				</DialogHeader>
				<Composer
					autoFocus
					guestbook={guestbook}
					initialText={drafts.current.get(place)}
					onPosted={() => {
						close();
						queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
					}}
					onText={(text) => {
						drafts.current.set(place, text);
					}}
					stage
				/>
			</DialogContent>
		</Dialog>
	);
}
