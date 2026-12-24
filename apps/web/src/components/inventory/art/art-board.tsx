"use client";

import {
	JIGSAW_HEIGHT,
	JIGSAW_PIECES,
	JIGSAW_WIDTH,
} from "@hype/contracts/art-jigsaw";
import {
	ART_PIECE_NUMBERS,
	type ArtPieceCount,
	type Artwork,
	artworkPicture,
	spareCopies,
} from "@hype/contracts/art-pieces";
import { cn } from "@hype/ui/lib/utils";
import { useId } from "react";

import { boardLabel } from "./art-words";

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** One piece in place: its part of the picture, with a lit edge. */
function PlacedPiece({
	clip,
	path,
	picture,
	order,
}: {
	clip: string;
	order: number;
	path: string;
	picture: string;
}) {
	return (
		<g
			className="motion-safe:fade-in motion-safe:zoom-in-90 origin-center [transform-box:fill-box] motion-safe:animate-in motion-safe:duration-500"
			style={{ animationDelay: `${order * 45}ms`, animationFillMode: "both" }}
		>
			<clipPath id={clip}>
				<path d={path} />
			</clipPath>
			<g clipPath={`url(#${clip})`}>
				<image
					height={JIGSAW_HEIGHT}
					href={picture}
					preserveAspectRatio="none"
					width={JIGSAW_WIDTH}
				/>
				{/* Twice the width: the clip leaves the inner half. */}
				<path className="fill-none stroke-black/45" d={path} strokeWidth={9} />
				<path className="fill-none stroke-white/35" d={path} strokeWidth={4} />
			</g>
		</g>
	);
}

/**
 * The jigsaw of an artwork: the pieces the player has in their places, a dark
 * cut-out for every other one, and how many spare copies there are of each.
 * A finished artwork without new pieces is the whole picture in its frame.
 */
export function ArtBoard({
	artwork,
	className,
	framed,
	pieces,
}: {
	artwork: Artwork;
	className?: string;
	/** The player finished it and holds no new pieces. */
	framed: boolean;
	pieces: readonly ArtPieceCount[];
}) {
	const id = useId();
	const picture = artworkPicture(artwork);
	const held = new Map(pieces.map((piece) => [piece.number, piece]));
	return (
		<div
			aria-label={framed ? artwork.alt : boardLabel(artwork, pieces)}
			className={cn(
				"relative rounded-xl p-2 shadow-black/30 shadow-lg sm:p-3",
				framed
					? "bg-linear-to-br from-amber-300 via-amber-600 to-amber-900"
					: "bg-linear-to-b from-zinc-700 to-zinc-900",
				className
			)}
			role="img"
		>
			<div className="relative overflow-hidden rounded-md bg-zinc-950">
				<svg
					aria-hidden="true"
					className="block h-auto w-full"
					viewBox={`0 0 ${JIGSAW_WIDTH} ${JIGSAW_HEIGHT}`}
				>
					<defs>
						<linearGradient id={`${id}-hole`} x1="0" x2="0" y1="0" y2="1">
							<stop offset="0" stopColor="#050507" />
							<stop offset="1" stopColor="#2b2b34" />
						</linearGradient>
					</defs>
					{framed ? (
						<image height={JIGSAW_HEIGHT} href={picture} width={JIGSAW_WIDTH} />
					) : (
						<>
							{JIGSAW_PIECES.map(({ path }) => (
								<path
									className="stroke-white/20"
									d={path}
									fill={`url(#${id}-hole)`}
									key={path}
									strokeWidth={3}
								/>
							))}
							{JIGSAW_PIECES.map(({ path }, index) =>
								held.get(index + 1)?.copies ? (
									<PlacedPiece
										clip={`${id}-${index}`}
										key={path}
										order={index}
										path={path}
										picture={picture}
									/>
								) : null
							)}
						</>
					)}
				</svg>
				{framed
					? null
					: ART_PIECE_NUMBERS.map((number) => {
							const centre = JIGSAW_PIECES[number - 1]?.centre;
							const piece = held.get(number);
							const spares = piece ? spareCopies(piece) : 0;
							if (!centre || (piece?.copies && spares === 0)) {
								return null;
							}
							const text = spares > 0 ? `+${spares}` : String(number);
							return (
								<span
									className={cn(
										"absolute -translate-x-1/2 -translate-y-1/2 tabular-nums",
										spares > 0
											? "rounded-full bg-black/80 px-2 py-0.5 font-semibold text-white text-xs sm:text-sm"
											: "font-display font-extrabold text-2xl text-white/45 sm:text-4xl"
									)}
									key={number}
									style={{
										left: percent(centre.x, JIGSAW_WIDTH),
										top: percent(centre.y, JIGSAW_HEIGHT),
									}}
								>
									{text}
								</span>
							);
						})}
			</div>
		</div>
	);
}
