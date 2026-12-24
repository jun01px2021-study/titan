"use client";

import { cn } from "@hype/ui/lib/utils";
import {
	ChevronLeftIcon,
	ChevronRightIcon,
	ImageIcon,
	RotateCwIcon,
	XIcon,
} from "lucide-react";
import { type CSSProperties, useState } from "react";

import type { PictureAttachments } from "@/hooks/use-picture-attachments";
import type { AttachedPicture } from "@/lib/picture-attachments";

import "./photo-stack/photo-stack.css";
import { StackCard } from "./photo-stack/stack-card";
import { photoRatio } from "./photo-stack/stack-geometry";
import { usePictureDrag } from "./use-picture-drag";

const percent = (picture: AttachedPicture) =>
	Math.round(picture.progress * 100);

/** "Uploading, 40%", for the bar and for screen readers. */
export function uploadLabel(picture: AttachedPicture): string {
	if (picture.state === "waiting") {
		return "Waiting to upload";
	}
	// All of it is sent: the server is saving it.
	return picture.progress >= 1
		? "Saving the picture"
		: `Uploading, ${percent(picture)}%`;
}

/** A small round button on a card, with a bigger place to tap. */
const ROUND =
	"relative flex size-6 items-center justify-center rounded-full text-foreground outline-none after:absolute after:-inset-1.5 focus-visible:ring-2 focus-visible:ring-ring";
/** Keep the caret, and a phone's keyboard, where they are. */
const keepCaret = (event: { preventDefault: () => void }) =>
	event.preventDefault();

/** The stored picture's size, or 0 by 0 until it is stored. */
const sizeOf = (picture: AttachedPicture) => ({
	height: picture.upload?.height ?? 0,
	width: picture.upload?.width ?? 0,
});

/** One place earlier or later; at either end it does nothing. */
function MoveButton({
	count,
	name,
	onMove,
	place,
	step,
}: {
	count: number;
	/** "picture 1". */
	name: string;
	onMove: (to: number) => void;
	place: number;
	step: -1 | 1;
}) {
	const to = place + step;
	const can = to >= 0 && to < count;
	const Arrow = step < 0 ? ChevronLeftIcon : ChevronRightIcon;
	return (
		<button
			aria-disabled={!can}
			aria-label={`Move ${name} ${step < 0 ? "earlier" : "later"}`}
			className={cn(ROUND, can ? "hover:bg-muted" : "opacity-40")}
			onClick={() => {
				if (can) {
					onMove(to);
				}
			}}
			onMouseDown={keepCaret}
			type="button"
		>
			<Arrow aria-hidden="true" className="size-4" />
		</button>
	);
}

/** How far it is: a bar across the middle of the card. */
function UploadBar({
	label,
	picture,
}: {
	label: string;
	picture: AttachedPicture;
}) {
	return (
		<span
			aria-label={`${label}: ${uploadLabel(picture)}`}
			aria-valuemax={100}
			aria-valuemin={0}
			aria-valuenow={percent(picture)}
			className="absolute inset-x-2 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-background/80"
			role="progressbar"
		>
			<span
				className={cn(
					"block h-full rounded-full bg-brand transition-[width] duration-200 ease-out motion-reduce:transition-none",
					picture.progress >= 1 && "animate-pulse motion-reduce:animate-none"
				)}
				style={{ width: `${percent(picture)}%` }}
			/>
		</span>
	);
}

function Card({
	count,
	label,
	locked,
	onMeasure,
	onMove,
	onRemove,
	onRetry,
	picture,
	place,
	ratio,
}: {
	count: number;
	/** "Picture 1". */
	label: string;
	/** The post is being sent: nothing can be taken out or moved. */
	locked: boolean;
	onMeasure: (ratio: number) => void;
	onMove: (to: number) => void;
	onRemove: () => void;
	onRetry: () => void;
	picture: AttachedPicture;
	/** Its place in the row, from 0. */
	place: number;
	/** Its own shape, width over height. */
	ratio: number;
}) {
	// A photo the browser cannot draw (HEIC), until its stored copy is there.
	const [unseen, setUnseen] = useState<string | null>(null);
	const src =
		unseen === picture.preview ? picture.upload?.url : picture.preview;
	const busy = picture.state === "waiting" || picture.state === "uploading";
	const name = label.toLowerCase();
	const moves = { count, name, onMove, place };
	return (
		<>
			{src ? (
				<StackCard
					draft
					eager
					onBroken={() => setUnseen(picture.preview)}
					onMeasure={onMeasure}
					photo={{ alt: "", id: picture.id, url: src, ...sizeOf(picture) }}
					ratio={ratio}
				/>
			) : (
				<span className="flex items-center justify-center ps-card text-muted-foreground">
					<ImageIcon aria-hidden="true" className="size-6" />
				</span>
			)}
			{busy ? <UploadBar label={label} picture={picture} /> : null}
			{picture.state === "failed" ? (
				<button
					aria-label={`Try ${name} again`}
					className="absolute inset-0 flex items-center justify-center rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
					onClick={onRetry}
					type="button"
				>
					<span className="flex size-9 items-center justify-center rounded-full bg-background/90 text-foreground">
						<RotateCwIcon aria-hidden="true" className="size-4" />
					</span>
				</button>
			) : null}
			{locked ? null : (
				<button
					aria-label={`Remove ${name}`}
					className={cn(
						ROUND,
						"absolute top-1.5 right-1.5 bg-background/90 hover:bg-background"
					)}
					onClick={onRemove}
					onMouseDown={keepCaret}
					type="button"
				>
					<XIcon aria-hidden="true" className="size-3.5" />
				</button>
			)}
			{locked || count < 2 ? null : (
				<span className="ps-draft-moves">
					<MoveButton {...moves} step={-1} />
					<MoveButton {...moves} step={1} />
				</span>
			)}
		</>
	);
}

/**
 * The pictures of a draft as the card stack's cards, each in its own shape:
 * how far they are, a button to take one out, and their order, which the
 * post keeps (`urls`). A card is dragged to its place, with a finger after a
 * short hold; the arrows on it move it one place, from the keyboard too.
 */
export function PictureStrip({
	pictures,
	locked = false,
	className,
}: {
	pictures: PictureAttachments;
	locked?: boolean;
	className?: string;
}) {
	const { items, store } = pictures;
	// The shape of a picture whose stored size is not known yet.
	const [measured, setMeasured] = useState<Readonly<Record<string, number>>>(
		{}
	);
	/** Told to screen readers after a move. */
	const [said, setSaid] = useState("");
	const tell = (place: number) =>
		setSaid(`Moved to place ${place + 1} of ${items.length}.`);
	const drag = usePictureDrag(store, tell);
	if (items.length === 0) {
		return null;
	}
	const errors = [...new Set(items.flatMap(({ error }) => error ?? []))];
	const movable = !locked && items.length > 1;
	const ratioOf = (picture: AttachedPicture) => {
		const { height, width } = sizeOf(picture);
		return photoRatio(width, height) ?? measured[picture.id] ?? 1;
	};
	const measure = (id: string, own: number) =>
		setMeasured((current) =>
			current[id] === own ? current : { ...current, [id]: own }
		);

	return (
		<div className={cn("min-w-0", className)}>
			<ul aria-label="Pictures to post" className="ps-draft" ref={drag.row}>
				{items.map((picture, index) => (
					// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a pointer drags the card, its arrow buttons do the same from the keyboard
					<li
						aria-label={`Picture ${index + 1} of ${items.length}`}
						className={cn(
							"ps-draft-card",
							picture.state === "failed" && "ring-2 ring-destructive"
						)}
						data-dragging={drag.dragging === picture.id || undefined}
						data-movable={movable || undefined}
						data-picture={picture.state}
						key={picture.id}
						onMouseDown={movable ? keepCaret : undefined}
						onPointerDown={movable ? drag.start(picture.id) : undefined}
						style={{ "--ps-own": ratioOf(picture) } as CSSProperties}
					>
						<Card
							count={items.length}
							label={`Picture ${index + 1}`}
							locked={locked}
							onMeasure={(own) => measure(picture.id, own)}
							onMove={(to) => {
								store.move(picture.id, to);
								tell(to);
							}}
							onRemove={() => store.remove(picture.id)}
							onRetry={() => store.retry(picture.id)}
							picture={picture}
							place={index}
							ratio={ratioOf(picture)}
						/>
					</li>
				))}
			</ul>
			<p aria-live="polite" className="sr-only" role="status">
				{said}
			</p>
			{errors.length > 0 ? (
				<p className="mt-1.5 text-destructive text-sm" role="alert">
					{errors.join(" ")}
				</p>
			) : null}
		</div>
	);
}
