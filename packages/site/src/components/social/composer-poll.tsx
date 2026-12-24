"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ListChecksIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { DraftWords } from "@/lib/post-draft-session";
import {
	EMPTY_THREAD,
	type PollDraft,
	pollFields,
	pollProblem,
	wantedPoll,
} from "./poll-draft";

/* Shown once the writer adds a poll. */
const PollFields = dynamic(
	() => import("./poll-fields").then((m) => m.PollFields),
	{ ssr: false }
);

/**
 * The poll of a new activity post (#354), kept in its draft where a forum
 * thread keeps its own. `off`: there are no polls here (a guestbook).
 */
export function useComposerPoll({
	edit,
	off,
	words,
}: {
	edit: (part: Partial<DraftWords>) => void;
	off: boolean;
	words: DraftWords;
}) {
	const draft = off ? null : (words.thread?.poll ?? null);
	// Closing the poll leaves it out, and opening it again brings it back.
	const [closed, setClosed] = useState<PollDraft | null>(null);
	const write = (poll: PollDraft | null) =>
		edit({ thread: poll && { ...EMPTY_THREAD, poll } });
	return {
		/** The post is sent with this; undefined: no poll. */
		body: wantedPoll(draft) ?? undefined,
		/** Takes it away (after posting or cancelling). */
		empty: () => {
			setClosed(null);
			write(null);
		},
		fields: draft ? (
			<PollFields
				className="pt-1 pb-2"
				onChange={write}
				poll={pollFields(draft)}
			/>
		) : null,
		off,
		open: draft !== null,
		problem: pollProblem(draft),
		toggle: () => {
			setClosed(draft);
			write(draft ? null : pollFields(closed));
		},
	};
}

export type ComposerPoll = ReturnType<typeof useComposerPoll>;

/** Adds the poll's fields under the text, or takes them away; none without polls. */
export function PollButton({
	inText,
	locked,
	poll,
}: {
	/** It stands under the text of a window, in words. */
	inText: boolean;
	/** The post is on its way. */
	locked: boolean;
	poll: ComposerPoll;
}) {
	if (poll.off) {
		return null;
	}
	const label = poll.open ? "Remove poll" : "Add poll";
	return (
		<Button
			aria-label={label}
			className={cn(
				"rounded-full text-muted-foreground",
				poll.open && "text-foreground"
			)}
			data-testid="post-poll"
			disabled={locked}
			onClick={poll.toggle}
			size={inText ? "sm" : "icon-sm"}
			title={inText ? undefined : label}
			type="button"
			variant="ghost"
		>
			<ListChecksIcon />
			{inText ? label : null}
		</Button>
	);
}
