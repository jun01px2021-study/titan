"use client";

import { GALLERY_SUBMISSION_LIMITS } from "@hype/contracts/gallery-submissions";
import type { GalleryAdminSubmission } from "@hype/contracts/gallery-submissions-schemas";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, ImageOffIcon } from "lucide-react";
import { useState } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { SubmissionThumb } from "@/components/gallery/submit/submission-thumb";
import { videoLength } from "@/components/gallery/video-length";
import { MediaViewer } from "@/components/media-viewer/media-viewer";
import { formatBytes } from "@/lib/format";

import { DecisionForm, useQueueKeys } from "./decision-form";
import { useDecide } from "./queries";
import { Sender } from "./sender";

/** The file is gone, or this browser cannot read it. */
function Gone({ what }: { what: "picture" | "video" }) {
	return (
		<div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl bg-card text-muted-foreground text-sm">
			<ImageOffIcon aria-hidden className="size-6" />
			The {what} could not be loaded.
		</div>
	);
}

/** The video in a player, from the private bucket and for staff only. */
function Video({ shot, src }: { shot: GalleryAdminSubmission; src: string }) {
	const [gone, setGone] = useState(false);
	return gone ? (
		<Gone what="video" />
	) : (
		// biome-ignore lint/a11y/useMediaCaption: a player's own clip; nobody writes captions for it
		<video
			aria-label={shot.caption ?? `Video by ${shot.uploader.name}`}
			className="aspect-video w-full rounded-xl bg-card object-contain outline-none focus-visible:ring-2 focus-visible:ring-ring"
			controls
			onError={() => setGone(true)}
			playsInline
			poster={shot.imageUrl}
			preload="metadata"
			src={src}
		/>
	);
}

/** "1920 × 1080 · 1:05 · 84.2 MB", of the video itself when it is one. */
function factsOf({ bytes, height, video, width }: GalleryAdminSubmission) {
	return [
		`${width} × ${height}`,
		video?.seconds ? videoLength(video.seconds) : null,
		formatBytes(video?.bytes ?? bytes),
	]
		.filter(Boolean)
		.join(" · ");
}

/** The bucket keeps a waiting file this long. */
const waitsUntil = (createdAt: string) =>
	new Date(
		Date.parse(createdAt) + GALLERY_SUBMISSION_LIMITS.pendingDays * 86_400_000
	).toISOString();

/** The screenshot, large; a click opens it full size. */
function Picture({ shot }: { shot: GalleryAdminSubmission }) {
	const [open, setOpen] = useState(false);
	const [gone, setGone] = useState(false);
	const alt = shot.caption ?? `Screenshot by ${shot.uploader.name}`;
	if (gone) {
		return <Gone what="picture" />;
	}
	return (
		<>
			<button
				aria-label="Open the screenshot full size"
				className="flex aspect-video w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-xl bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => setOpen(true)}
				type="button"
			>
				{/* biome-ignore lint/performance/noImgElement: a private file behind the API, for staff only */}
				{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a failed load, not an interaction */}
				<img
					alt={alt}
					className="size-full object-contain"
					height={shot.height}
					onError={() => setGone(true)}
					src={shot.imageUrl}
					width={shot.width}
				/>
			</button>
			<MediaViewer
				items={[
					{
						alt,
						caption: shot.caption ?? undefined,
						height: shot.height,
						id: shot.id,
						src: shot.imageUrl,
						width: shot.width,
					},
				]}
				onOpenChange={setOpen}
				open={open}
			/>
		</>
	);
}

/**
 * The pending queue: one screenshot or video large, the others in a strip under it,
 * and the answer beside it. Arrow keys move through the strip.
 */
export function ReviewDesk({
	hasMore,
	loadingMore,
	onMore,
	shots,
}: {
	hasMore: boolean;
	loadingMore: boolean;
	onMore: () => void;
	shots: readonly GalleryAdminSubmission[];
}) {
	const decide = useDecide();
	const [chosen, setChosen] = useState({ at: 0, id: "" });
	const found = shots.findIndex((item) => item.id === chosen.id);
	// Answered and gone from the list: the one that moved into its place.
	const at =
		found === -1 ? Math.max(0, Math.min(chosen.at, shots.length - 1)) : found;
	const shot = shots[at];
	const go = (next: number) => {
		const target = shots[next];
		if (target) {
			setChosen({ at: next, id: target.id });
		}
	};
	useQueueKeys({
		arrowleft: () => go(at - 1),
		arrowright: () => go(at + 1),
	});
	if (!shot) {
		return null;
	}
	return (
		<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
			<div className="min-w-0 space-y-3">
				{shot.video ? (
					<Video key={shot.id} shot={shot} src={shot.video.url} />
				) : (
					<Picture key={shot.id} shot={shot} />
				)}
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0 text-sm">
						<p className="break-words font-medium">
							{shot.caption ?? "No caption"}
						</p>
						<p className="text-sm tabular-nums">From {shot.year}</p>
						<p className="break-words text-sm">
							{shot.place === "map" && shot.map
								? `For the gallery of ${shot.map}`
								: "For the We Are Titan wall"}
						</p>
						<p className="truncate text-muted-foreground text-xs">
							{shot.fileName}
						</p>
						<p className="text-muted-foreground text-xs tabular-nums">
							{factsOf(shot)}
						</p>
						<div className="flex flex-wrap items-baseline gap-x-1 text-muted-foreground text-xs">
							Without an answer the file is deleted on
							<StaffTime
								date={waitsUntil(shot.createdAt)}
								dateOnly
								relative={false}
							/>
						</div>
					</div>
					<div className="flex shrink-0 gap-1">
						<Button
							aria-label="Previous screenshot"
							disabled={at === 0}
							onClick={() => go(at - 1)}
							size="icon-sm"
							type="button"
							variant="secondary"
						>
							<ChevronLeftIcon />
						</Button>
						<Button
							aria-label="Next screenshot"
							disabled={at >= shots.length - 1}
							onClick={() => go(at + 1)}
							size="icon-sm"
							type="button"
							variant="secondary"
						>
							<ChevronRightIcon />
						</Button>
					</div>
				</div>
				{shots.length > 1 ? (
					<ul
						aria-label="Waiting for an answer"
						className="-mx-1 flex gap-2 overflow-x-auto p-1"
					>
						{shots.map((item, i) => (
							<li className="shrink-0" key={item.id}>
								<button
									aria-current={i === at}
									aria-label={`${item.video ? "Video" : "Screenshot"} ${i + 1}, by ${item.uploader.name}`}
									className={cn(
										"block rounded-lg outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring",
										i === at
											? "ring-2 ring-brand"
											: "opacity-70 hover:opacity-100"
									)}
									onClick={() => go(i)}
									type="button"
								>
									<SubmissionThumb className="w-28" submission={item} />
								</button>
							</li>
						))}
						{hasMore ? (
							<li className="flex shrink-0 items-center">
								<Button
									disabled={loadingMore}
									onClick={onMore}
									size="sm"
									type="button"
									variant="secondary"
								>
									{loadingMore ? "Loading…" : "Load more"}
								</Button>
							</li>
						) : null}
					</ul>
				) : null}
			</div>
			<div className="space-y-5">
				<Panel className="space-y-3">
					<PanelTitle
						actions={
							<StaffTime className="text-right text-xs" date={shot.createdAt} />
						}
						title="Sent by"
					/>
					<Sender uploader={shot.uploader} />
				</Panel>
				<Panel className="space-y-4">
					<PanelTitle title="Decision" />
					<DecisionForm
						key={shot.id}
						onDecide={(decision) => decide.mutate(decision)}
						pending={decide.isPending}
						submission={shot}
					/>
				</Panel>
			</div>
		</div>
	);
}
