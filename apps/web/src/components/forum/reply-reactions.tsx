"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { SmilePlusIcon } from "lucide-react";
import { ROW_BUTTON, ROW_ICON } from "@/components/social/action-row";
import type { FeedComment } from "@/components/social/types";
import { EmotePicker } from "./emote-picker";
import type { ReplyReaction } from "./reply-reaction";
import { Reactions } from "./thread-stats";

type OnReact = (reaction: ReplyReaction) => void;

/** Picks an emote for a reply, beside Like and Reply (#1235). */
export function ReactButton({
	comment,
	onReact,
}: {
	comment: FeedComment;
	onReact: OnReact;
}) {
	const used = new Set(comment.reactions?.map((r) => r.emote.id));
	return (
		<EmotePicker
			exclude={used}
			onPick={(emote) => onReact({ emote, id: comment.id, reacted: true })}
			trigger={
				<Button
					aria-label={`React to ${plainPlayerName(comment.author.name)}`}
					className={cn(ROW_BUTTON, "px-[7px]")}
					data-tap=""
					title="React"
					variant="ghost"
				/>
			}
		>
			<SmilePlusIcon className={ROW_ICON} strokeWidth={2} />
			<span data-quiet-word="">react</span>
		</EmotePicker>
	);
}

/** A reply's emotes with their counts; read-only without `onReact`. */
export function ReplyReactions({
	comment,
	onReact,
}: {
	comment: FeedComment;
	onReact: OnReact | undefined;
}) {
	return (
		<Reactions
			canReact={onReact !== undefined}
			className="pt-2 pb-1 max-md:pt-3"
			id={comment.id}
			onToggle={({ emote, mine }) =>
				onReact?.({ emote, id: comment.id, reacted: !mine })
			}
			reactions={comment.reactions ?? []}
		/>
	);
}
