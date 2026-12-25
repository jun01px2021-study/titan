"use client";

import {
	ART_FINISH_XP,
	ART_PIECES_EACH,
	type ArtFinishResult,
	type ArtProgress,
	type Artwork,
	canFinish,
	finishedName,
} from "@hype/contracts/art-pieces";
import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { FrameIcon, StoreIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { GotItems } from "@/components/inventory/got-items";
import { QualityDot } from "@/components/items/item-image";
import { toast } from "@/lib/toast";

import { ArtBoard } from "./art-board";
import { heldPieces, neededLine, sparesLine } from "./art-words";
import { FinishDialog } from "./finish-dialog";
import { useFinishArt } from "./use-art";

function tellFinished(artwork: Artwork, { repeated, xp }: ArtFinishResult) {
	if (repeated) {
		toast.info(`${artwork.name} was already finished. Nothing was taken.`);
		return;
	}
	toast.success(`${finishedName(artwork)} is yours`, {
		description:
			xp > 0
				? `+${xp.toLocaleString("en-US")} XP. It is in your inventory.`
				: "It is in your inventory.",
	});
}

/** What finishing gives, and how often the player did. */
function Reward({ finished }: { finished: number }) {
	if (finished > 0) {
		return (
			<p className="text-sm">
				<QualityDot className="mr-1.5" quality="Iconic" />
				{finished === 1 ? "Finished" : `Finished ${finished} times`}
			</p>
		);
	}
	return (
		<p className="text-sm">
			<QualityDot className="mr-1.5" quality="Iconic" />
			Finish it for an Iconic artwork and{" "}
			{ART_FINISH_XP.toLocaleString("en-US")} XP
		</p>
	);
}

/** The player's own numbers, with the finish button. */
function OwnPieces({
	artwork,
	onFinished,
	progress,
}: {
	artwork: Artwork;
	onFinished: () => void;
	progress: ArtProgress;
}) {
	const [asking, setAsking] = useState(false);
	/** The artwork the last press made, with its buttons (#2058). */
	const [made, setMade] = useState<ArtFinishResult["item"] | null>(null);
	const finish = useFinishArt((result) => {
		tellFinished(artwork, result);
		setMade(result.item);
		if (!result.repeated) {
			onFinished();
		}
	});
	const { finished, pieces } = progress;
	const held = heldPieces(pieces);
	const needed = neededLine(pieces);
	const spares = sparesLine(pieces);
	return (
		<>
			<Progress
				aria-label={`Pieces of ${artwork.name}`}
				max={ART_PIECES_EACH}
				value={held}
			>
				<span className="text-sm tabular-nums">
					<strong className="font-semibold">{held}</strong> of {ART_PIECES_EACH}{" "}
					pieces
				</span>
			</Progress>
			<div className="space-y-1 text-muted-foreground text-sm">
				<p>{needed ?? "You have every piece."}</p>
				{spares ? <p>{spares}</p> : null}
			</div>
			{made ? (
				<div className="flex flex-wrap gap-2 pt-1">
					<GotItems items={[made]} />
				</div>
			) : null}
			<div className="flex flex-wrap gap-2 pt-1">
				<Button
					disabled={!canFinish(pieces) || finish.isPending}
					onClick={() => setAsking(true)}
				>
					<FrameIcon />
					{finish.isPending ? "Finishing" : "Finish the artwork"}
				</Button>
				<Button
					nativeButton={false}
					render={
						<Link
							href={
								`/market?q=${encodeURIComponent(`Art Piece: ${artwork.name}`)}` as Route
							}
						/>
					}
					variant="outline"
				>
					<StoreIcon />
					Pieces for sale
				</Button>
			</div>
			<FinishDialog
				artwork={artwork}
				first={finished === 0}
				onConfirm={() => finish.mutate(progress)}
				onOpenChange={setAsking}
				open={asking}
			/>
		</>
	);
}

/** One artwork: its jigsaw, what the player has of it, and its maker. */
export function ArtworkPanel({
	artwork,
	progress,
}: {
	artwork: Artwork;
	/** Undefined while it loads, and for a visitor who is not signed in. */
	progress: ArtProgress | undefined;
}) {
	/** Goes up with every finish: a new burst. */
	const [bursts, setBursts] = useState(0);
	const pieces = progress?.pieces ?? [];
	const finished = progress?.finished ?? 0;
	return (
		<section
			aria-labelledby={`${artwork.id}-title`}
			className="grid scroll-mt-20 items-center gap-4 rounded-2xl bg-card p-3 sm:p-5 lg:grid-cols-[3fr_2fr] lg:gap-6"
			id={artwork.id}
		>
			<div className="relative">
				<ArtBoard
					artwork={artwork}
					framed={finished > 0 && heldPieces(pieces) === 0}
					pieces={pieces}
				/>
				{bursts > 0 ? (
					<ConfettiBurst count={36} key={bursts} spread={190} />
				) : null}
			</div>
			<div className="space-y-3 px-1 pb-1 lg:px-0">
				<div className="space-y-1">
					<h2
						className="font-display font-extrabold text-2xl uppercase leading-tight"
						id={`${artwork.id}-title`}
					>
						{artwork.name}
					</h2>
					<p className="text-muted-foreground text-sm">{artwork.credit}</p>
				</div>
				<Reward finished={finished} />
				{progress ? (
					<OwnPieces
						artwork={artwork}
						onFinished={() => setBursts((n) => n + 1)}
						progress={progress}
					/>
				) : null}
			</div>
		</section>
	);
}
