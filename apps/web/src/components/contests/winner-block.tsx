import type { ContestType } from "@hype/contracts/art-contests";
import type { ContestWinner } from "@hype/contracts/art-contests-schemas";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { TrophyIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { countLabel } from "@/lib/format";

import { EntryAuthor } from "./entry-author";

/** What happened to the winner's art. */
function winnerNote(type: ContestType, winner: ContestWinner): string {
	if (!winner.confirmedAt) {
		return "Staff check the result before the picture goes on the site.";
	}
	return type === "banner"
		? "This picture was put on the home page."
		: "This picture was made into an avatar frame.";
}

/** The entry that won, over the gallery of a finished contest. */
export function WinnerBlock({
	type,
	winner,
}: {
	type: ContestType;
	winner: ContestWinner;
}) {
	const { entry, itemId } = winner;
	const wide = type === "banner";
	return (
		<section
			aria-label="Winner"
			className={cn(
				"overflow-hidden rounded-2xl bg-card",
				!wide && "sm:flex sm:items-center"
			)}
		>
			{/* biome-ignore lint/performance/noImgElement: a player's upload, served from the media storage */}
			<img
				alt={entry.title}
				className={
					wide
						? "aspect-[16/7] w-full object-cover"
						: "mx-auto aspect-square w-full max-w-64 object-contain p-4"
				}
				height={entry.picture.height}
				src={entry.picture.url}
				width={entry.picture.width}
			/>
			<div className="min-w-0 flex-1 space-y-3 p-4 md:p-5">
				<h2 className="flex items-center gap-2 font-semibold text-base">
					<TrophyIcon aria-hidden className="size-5 text-brand-text" />
					Winner
				</h2>
				<div className="space-y-2">
					<p className="break-words font-medium text-lg leading-tight">
						{entry.title}
					</p>
					<EntryAuthor author={entry.author} />
				</div>
				<p className="text-muted-foreground text-sm">
					{entry.votes === null ? null : `${countLabel(entry.votes, "vote")}. `}
					{winnerNote(type, winner)}
				</p>
				{itemId ? (
					<Button
						className="pointer-coarse:h-11 max-sm:h-11"
						nativeButton={false}
						render={<Link href={`/market/${itemId}` as Route} />}
						variant="secondary"
					>
						See the avatar frame
					</Button>
				) : null}
			</div>
		</section>
	);
}
