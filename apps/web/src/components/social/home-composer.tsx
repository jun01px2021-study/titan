"use client";

import { DRAFT_TEXT_MAX } from "@hype/contracts/social-limits";
import { Button } from "@hype/ui/components/button";
import { MessagesSquareIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { NEW_THREAD_BOX } from "@/components/forum/use-new-thread";
import { BoxComposer } from "@/components/social/box-composer";
import { POST_MAX_LENGTH } from "@/components/social/composer-card";
import type { FeedPost } from "@/components/social/types";
import { useBoxDraft } from "@/components/social/use-box-draft";
import { useMe } from "@/hooks/use-me";
import { useStoredValue } from "@/hooks/use-stored-value";
import { carryDraft } from "./carry-draft";

/* The forum's editor, a chunk of its own: loaded on "Forum thread". */
const NewThreadBox = dynamic(
	() => import("@/components/forum/new-thread-box").then((m) => m.NewThreadBox),
	{ loading: () => <div aria-hidden="true" className="h-48" />, ssr: false }
);

/**
 * Home's box (#529): a feed post, or a forum thread for a player who may
 * start one (with a Steam profile). Each has its own draft (#240), and the
 * browser remembers which one was being written.
 */
export function HomeComposer({
	onPosted,
}: {
	onPosted: (post: FeedPost) => void;
}) {
	const steamId = useMe().data?.user.steamId;
	const [mode, setMode] = useStoredValue("composer:home");
	const [switched, setSwitched] = useState(false);
	const { session: post } = useBoxDraft("home", "post");
	const { session: thread } = useBoxDraft(NEW_THREAD_BOX, "thread");
	if (steamId && mode === "thread") {
		return (
			<NewThreadBox
				focused={switched}
				onCreated={() => {
					setSwitched(false);
					setMode(null);
				}}
				onPost={() => {
					if (post && thread) {
						carryDraft(thread, post, POST_MAX_LENGTH);
					}
					setSwitched(true);
					setMode(null);
				}}
			/>
		);
	}
	return (
		<BoxComposer
			autoFocus={switched}
			onPosted={onPosted}
			tools={(locked) =>
				steamId && post && thread ? (
					<Button
						disabled={locked}
						onClick={() => {
							carryDraft(post, thread, DRAFT_TEXT_MAX);
							setSwitched(true);
							setMode("thread");
						}}
						// The caret, and so this row, stays while it is pressed.
						onMouseDown={(e) => e.preventDefault()}
						size="sm"
						type="button"
						variant="ghost"
					>
						<MessagesSquareIcon />
						Forum thread
					</Button>
				) : null
			}
		/>
	);
}
