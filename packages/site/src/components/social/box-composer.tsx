"use client";

import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { useMe } from "@/hooks/use-me";
import type { DraftSession } from "@/lib/post-draft-session";
import { Composer, type GuestbookTarget } from "./composer";
import { DraftButtons, useHasDraft } from "./draft-buttons";
import { liveDrafts } from "./live-drafts";
import type { FeedPost } from "./types";
import { useBoxDraft } from "./use-box-draft";

/* The window with the list, a chunk of its own: loaded on "Drafts". */
const NewPostDialog = dynamic(
	() => import("./new-post-dialog").then((m) => m.NewPostDialog),
	{ ssr: false }
);

/** Under the text, while the box is in use. */
function DraftRow(props: {
	children: ReactNode;
	locked: boolean;
	onList: () => void;
	session: DraftSession;
}) {
	const shown = useHasDraft(props.session);
	return (
		<DraftButtons
			{...props}
			className={
				shown ? "-ml-2 pt-1" : "-ml-2 hidden pt-1 group-focus-within/card:flex"
			}
		/>
	);
}

/**
 * The post composer that stands on a page: on Home, and in a guestbook. What
 * is written in it saves itself (#240) and is back in the same box after a
 * reload, with its pictures and options. "Drafts" opens the list in the plus
 * button's window; `tools` stand next to it.
 */
export function BoxComposer({
	autoFocus,
	guestbook = null,
	onPosted,
	tools,
}: {
	autoFocus?: boolean;
	guestbook?: GuestbookTarget | null;
	onPosted: (post: FeedPost) => void;
	/** `locked` while the post is on its way. */
	tools?: (locked: boolean) => ReactNode;
}) {
	const userId = useMe().data?.user.id;
	const { key, session } = useBoxDraft(
		guestbook ? `guestbook:${guestbook.steamId}` : "home",
		"post",
		guestbook
	);
	const [listed, setListed] = useState(false);
	const [mounted, setMounted] = useState(false);
	return (
		<>
			<Composer
				autoFocus={autoFocus}
				footer={
					session
						? (locked) => (
								<DraftRow
									locked={locked}
									onList={() => {
										setMounted(true);
										setListed(true);
									}}
									session={session}
								>
									{tools?.(locked)}
								</DraftRow>
							)
						: undefined
				}
				guestbook={guestbook}
				key={key}
				onPosted={(post) => {
					if (session) {
						liveDrafts.fresh(session);
					}
					onPosted(post);
				}}
				onRefused={() => {
					if (session) {
						liveDrafts.putBack(session);
					}
				}}
				session={session ?? undefined}
			/>
			{mounted && userId ? (
				<NewPostDialog
					guestbook={guestbook}
					key={userId}
					onOpenChange={setListed}
					open={listed}
					startListed
					userId={userId}
				/>
			) : null}
		</>
	);
}
