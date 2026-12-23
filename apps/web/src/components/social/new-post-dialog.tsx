"use client";

import type { PostDraft } from "@hype/contracts/post-drafts";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, XIcon } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";

import { Composer, type GuestbookTarget } from "@/components/social/composer";
import { errorToast } from "@/components/social/feedback";
import type { DraftSession } from "@/lib/post-draft-session";
import { toast } from "@/lib/toast";
import { keepOnly, openDraft, startDraft } from "./live-drafts";
import { PostDraftsList } from "./post-drafts-list";

/** The window closed: what is in it is saved, and the writer is told. */
async function keepDraft(session: DraftSession) {
	if (session.taken()) {
		return;
	}
	const { changed, empty, failedPicture, uploading } = session.state();
	const saved = await session.save();
	if (!saved) {
		errorToast(
			session.problem(),
			"Couldn't save your draft. Open the window again to keep it."
		);
	} else if (uploading) {
		toast.info("Your pictures are still uploading. The draft keeps them too.");
	} else if (failedPicture) {
		toast.error(
			"A picture didn't upload, so your draft is without it. Open the window again to retry."
		);
	} else if (changed && !empty) {
		toast.success("Saved to Drafts");
	}
}

const HEADER_BUTTON = {
	// The cross and the arrow stand over the picture's left edge.
	className: "-ml-1.5",
	size: "icon-sm",
	variant: "ghost",
} as const;

/** The button that had the focus is gone when the list opens. */
const takeFocus = (button: HTMLButtonElement | null) => button?.focus();

/** What is in the window: the post, or the list of drafts. */
function PostWindow({
	current,
	guestbook,
	onPosted,
	userId,
}: {
	/** The draft in the window, for when it closes. */
	current: RefObject<DraftSession | null>;
	guestbook: GuestbookTarget | null;
	onPosted: (session: DraftSession) => void;
	userId: string;
}) {
	const [session, setSession] = useState(() => startDraft(userId, guestbook));
	const [listed, setListed] = useState(false);
	useEffect(() => {
		current.current = session;
		keepOnly(session);
	}, [current, session]);

	const goOn = (draft: PostDraft) => {
		if (draft.id !== session.id) {
			setSession(openDraft(userId, draft));
			if (draft.guestbook && !draft.guestbook.steamId) {
				toast.info(
					`${draft.guestbook.name} is no longer here, so this is an ordinary post now.`
				);
			}
		}
		setListed(false);
	};

	if (listed) {
		return (
			<>
				<DialogHeader className="z-10 flex-row items-center px-4 sm:pt-3">
					<Button
						{...HEADER_BUTTON}
						aria-label="Back to your post"
						onClick={() => setListed(false)}
						ref={takeFocus}
					>
						<ArrowLeftIcon />
					</Button>
					<DialogTitle>Drafts</DialogTitle>
				</DialogHeader>
				<PostDraftsList
					onDeleted={(id) => {
						if (id === session.id) {
							setSession(startDraft(userId, guestbook));
						}
					}}
					onOpen={goOn}
					session={session}
				/>
			</>
		);
	}
	return (
		<>
			<DialogHeader className="z-10 flex-row items-center justify-between px-4 sm:pt-3">
				<DialogClose render={<Button {...HEADER_BUTTON} aria-label="Close" />}>
					<XIcon />
				</DialogClose>
				<DialogTitle className="sr-only">
					{session.guestbook
						? `Write in ${session.guestbook.name}'s guestbook`
						: "New post"}
				</DialogTitle>
				<Button
					className="-mr-2.5 rounded-full font-semibold"
					onClick={() => setListed(true)}
					size="sm"
					variant="ghost"
				>
					Drafts
				</Button>
			</DialogHeader>
			<Composer
				autoFocus
				guestbook={session.guestbook}
				key={session.id}
				onPosted={() => onPosted(session)}
				session={session}
			/>
		</>
	);
}

/**
 * The post composer over any page (#1552), opened by the plus button. Closing
 * it posts nothing and saves a draft to the account (#240), so a tap beside
 * it loses nothing; "Drafts" lists them. With `guestbook` it writes in that
 * player's guestbook.
 */
export function NewPostDialog({
	guestbook,
	onOpenChange,
	open,
	userId,
}: {
	guestbook: GuestbookTarget | null;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	userId: string;
}) {
	const queryClient = useQueryClient();
	const current = useRef<DraftSession | null>(null);
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next && current.current) {
					keepDraft(current.current);
				}
				onOpenChange(next);
			}}
			open={open}
		>
			{/* No padding of its own: the composer brings it. The text scrolls
			    between the header and the bottom row (on a phone the drawer
			    does, and both stay pinned). */}
			<DialogContent
				className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[560px]"
				showCloseButton={false}
			>
				<PostWindow
					current={current}
					guestbook={guestbook}
					onPosted={(session) => {
						// Another draft may be in the window by now.
						if (current.current === session) {
							onOpenChange(false);
						}
						queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
					}}
					userId={userId}
				/>
			</DialogContent>
		</Dialog>
	);
}
