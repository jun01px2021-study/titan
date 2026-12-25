"use client";

import { useQueryClient } from "@tanstack/react-query";

import { Composer } from "./composer";
import { EditDialog } from "./edit-dialog";
import { QuotedPost } from "./quoted-post";
import type { FeedPost } from "./types";

/**
 * "Quote" on a post (#789): the composer with that post under the text, over
 * the page it is on (a bottom drawer on a phone). Closing it with something
 * written asks first; a quote that is refused keeps everything.
 */
export function QuoteDialog({
	onOpenChange,
	onPosted,
	open,
	post,
}: {
	onOpenChange: (open: boolean) => void;
	/** The quote is out. */
	onPosted: (quote: FeedPost) => void;
	open: boolean;
	post: FeedPost;
}) {
	const queryClient = useQueryClient();
	return (
		<EditDialog
			discard={{
				description: "What you wrote is not saved.",
				title: "Discard your quote?",
			}}
			onOpenChange={onOpenChange}
			open={open}
			title="Quote post"
		>
			{({ guard, onSaved }) => (
				<Composer
					autoFocus
					className="mx-0 mb-0"
					onCancel={onSaved}
					onPosted={(quote) => {
						onPosted(quote);
						onSaved();
						queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
					}}
					onWriting={(writing) => {
						guard.current = writing;
					}}
					quote={{
						card: <QuotedPost className="mt-2" post={post} still />,
						postId: post.id,
					}}
				/>
			)}
		</EditDialog>
	);
}
