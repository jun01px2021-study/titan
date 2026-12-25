"use client";

import {
	GALLERY_REJECT_NOTE_MAX,
	GALLERY_REJECT_REASON_IDS,
	GALLERY_SUBMISSION_LIMITS,
	type GalleryRejectReason,
	galleryRejectLabel,
} from "@hype/contracts/gallery-submissions";
import type { GalleryAdminSubmission } from "@hype/contracts/gallery-submissions-schemas";
import { Button } from "@hype/ui/components/button";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Kbd } from "@hype/ui/components/kbd";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { useEffect, useId, useState } from "react";

import { MapField } from "@/components/gallery/submit/map-field";
import { YearField } from "@/components/gallery/submit/year-field";

import type { Decision } from "./queries";

const TYPING = /^(INPUT|TEXTAREA|SELECT)$/;
const LETTER = /^[a-z]$/;
/** Typing or picking somewhere, or a dialog, list or the viewer is open. */
const busy = ({ key, target }: KeyboardEvent) =>
	(target instanceof HTMLElement &&
		(target.isContentEditable ||
			TYPING.test(target.tagName) ||
			// Digits and arrows change the year while its field has the focus, and
			// arrows move through a video that is being watched.
			((target.role === "combobox" || target.tagName === "VIDEO") &&
				!LETTER.test(key.toLowerCase())))) ||
	document.querySelector(
		'[role="dialog"], [role="alertdialog"], [role="listbox"]'
	) !== null;

/** Single keys for the queue, off while typing. */
export function useQueueKeys(keys: Record<string, (() => void) | undefined>) {
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const run = keys[event.key.toLowerCase()];
			const modified = event.metaKey || event.ctrlKey || event.altKey;
			if (!run || modified || event.repeat || busy(event)) {
				return;
			}
			event.preventDefault();
			run();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});
}

/**
 * The answer to one screenshot or video: its year, caption and map as the wall or
 * the map's gallery will show them, then Accept, or a reason and Reject.
 * Keys: A accepts, 1 to 7 pick a reason, R rejects with it. Give it the submission's id as `key`.
 */
export function DecisionForm({
	onDecide,
	pending,
	submission,
}: {
	onDecide: (decision: Decision) => void;
	/** An answer is on its way. */
	pending: boolean;
	submission: GalleryAdminSubmission;
}) {
	const id = useId();
	const [caption, setCaption] = useState(submission.caption ?? "");
	const [map, setMap] = useState(submission.map);
	const [showName, setShowName] = useState(submission.showName);
	const [year, setYear] = useState(submission.year);
	const [reason, setReason] = useState<GalleryRejectReason | null>(null);
	const [note, setNote] = useState("");
	const [missing, setMissing] = useState<"map" | "note" | "reason" | null>(
		null
	);
	const forMap = submission.place === "map";

	const accept = () => {
		if (pending) {
			return;
		}
		if (forMap && !map) {
			setMissing("map");
			return;
		}
		onDecide({
			accept: {
				caption: caption.trim() || null,
				map,
				// Left out keeps the player's choice.
				...(showName ? {} : { showName: false }),
				year,
			},
			id: submission.id,
		});
	};
	const reject = () => {
		if (pending) {
			return;
		}
		if (!reason) {
			setMissing("reason");
			return;
		}
		if (reason === "other" && note.trim().length < 3) {
			setMissing("note");
			document.getElementById(`${id}-note`)?.focus();
			return;
		}
		onDecide({
			id: submission.id,
			reject: { note: note.trim() || undefined, reason },
		});
	};
	const choose = (next: GalleryRejectReason) => {
		setReason(next);
		setMissing(null);
	};
	useQueueKeys({
		a: accept,
		r: reject,
		...Object.fromEntries(
			GALLERY_REJECT_REASON_IDS.map((key, i) => [
				String(i + 1),
				() => choose(key),
			])
		),
	});

	return (
		<div className="space-y-5">
			<fieldset className="min-w-0 space-y-4" disabled={pending}>
				<YearField disabled={pending} onChange={setYear} value={year} />
				<Field>
					<FieldLabel htmlFor={`${id}-caption`}>Caption</FieldLabel>
					<Input
						id={`${id}-caption`}
						maxLength={GALLERY_SUBMISSION_LIMITS.captionMax}
						onChange={(event) => setCaption(event.target.value)}
						placeholder="None"
						value={caption}
					/>
				</Field>
				<MapField
					onChange={(next) => {
						setMap(next);
						setMissing(null);
					}}
					optional={false}
					value={map}
				/>
				{missing === "map" ? (
					<p className="text-destructive text-sm" role="alert">
						Pick the map first. The {submission.video ? "video" : "screenshot"}{" "}
						goes in its gallery.
					</p>
				) : null}
				{submission.showName ? (
					<Field className="justify-between" orientation="horizontal">
						<FieldLabel htmlFor={`${id}-name`}>
							Credit {submission.uploader.name}{" "}
							{forMap ? "in the map's gallery" : "on the wall"}
						</FieldLabel>
						<Switch
							checked={showName}
							id={`${id}-name`}
							onCheckedChange={setShowName}
						/>
					</Field>
				) : (
					<p className="text-muted-foreground text-sm">
						The player asked not to be named.
					</p>
				)}
				<Button
					busy={pending}
					className="w-full"
					onClick={accept}
					type="button"
				>
					Accept
					<Kbd className="pointer-coarse:hidden">A</Kbd>
				</Button>
			</fieldset>
			<fieldset className="min-w-0 space-y-3" disabled={pending}>
				<legend className="mb-2 flex w-full items-baseline justify-between gap-2 font-medium text-sm">
					Or reject it because
					<span className="pointer-coarse:hidden font-normal text-muted-foreground text-xs">
						keys 1 to {GALLERY_REJECT_REASON_IDS.length}
					</span>
				</legend>
				<div className="flex flex-wrap gap-1.5">
					{GALLERY_REJECT_REASON_IDS.map((key) => (
						<button
							aria-pressed={reason === key}
							className={cn(
								"min-h-8 rounded-lg px-2.5 py-1 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
								reason === key
									? "bg-foreground text-background"
									: "bg-tint hover:bg-tint-strong"
							)}
							key={key}
							onClick={() => choose(key)}
							type="button"
						>
							{galleryRejectLabel(key, Boolean(submission.video))}
						</button>
					))}
				</div>
				<Field>
					<FieldLabel className="justify-between" htmlFor={`${id}-note`}>
						Note to the player
						{reason === "other" ? null : (
							<span className="font-normal text-muted-foreground text-xs">
								optional
							</span>
						)}
					</FieldLabel>
					<Input
						aria-invalid={missing === "note" || undefined}
						id={`${id}-note`}
						maxLength={GALLERY_REJECT_NOTE_MAX}
						onChange={(event) => {
							setNote(event.target.value);
							setMissing(null);
						}}
						value={note}
					/>
				</Field>
				{missing === "reason" || missing === "note" ? (
					<p className="text-destructive text-sm" role="alert">
						{missing === "reason"
							? "Choose a reason first. The player reads it."
							: "Say why in a few words. The player reads it."}
					</p>
				) : null}
				<Button
					busy={pending}
					className="w-full"
					onClick={reject}
					type="button"
					variant="destructive"
				>
					Reject
					<Kbd className="pointer-coarse:hidden">R</Kbd>
				</Button>
			</fieldset>
		</div>
	);
}
