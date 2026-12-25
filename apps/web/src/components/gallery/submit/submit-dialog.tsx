"use client";

import { GALLERY_SUBMISSION_LIMITS } from "@hype/contracts/gallery-submissions";
import type { GalleryMySubmissions } from "@hype/contracts/gallery-submissions-schemas";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Switch } from "@hype/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useId } from "react";

import { QueryError } from "@/components/site/query-state";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";
import { toast } from "@/lib/toast";

import { MapField } from "./map-field";
import { PicturePicker } from "./picture-picker";
import {
	leftToday,
	mySubmissionsQuery,
	type ScreenshotLimits,
	type ScreenshotMap,
	type ScreenshotToSend,
	screenshotRules,
	sendErrorText,
	sendScreenshot,
} from "./submissions";
import { SUBMIT_HASH, signInReturn } from "./use-page-hash";
import {
	isVideo,
	type ScreenshotDraft,
	type useScreenshotDraft,
} from "./use-screenshot-draft";
import { useVideoUpload, type VideoUpload } from "./use-video-upload";
import { VideoProgress } from "./video-progress";
import { VIDEO_RULES } from "./videos";
import { YearField } from "./year-field";

/** A sentence in place of the form: signed out, stopped, or enough for today. */
function Notice({ children }: { children: ReactNode }) {
	return (
		<div className="space-y-3 rounded-lg bg-tint p-4 text-sm">{children}</div>
	);
}

/** Where the screenshot goes, for the server and in words. */
function destination(map: ScreenshotMap | undefined): {
	goesTo: Pick<ScreenshotToSend, "place"> & { map?: string };
	words: { description: string; showName: string };
} {
	if (map) {
		return {
			goesTo: { map: map.name, place: "map" },
			words: {
				description: `It joins the gallery of ${map.title} after staff accept it.`,
				showName: "Show my name with the picture",
			},
		};
	}
	return {
		goesTo: {},
		words: {
			description: "It joins the We Are Titan wall after staff accept it.",
			showName: "Show my name on the wall",
		},
	};
}

/** Nothing until the player's own count is read. */
const leftText = (left: number | null, perDay: number) =>
	left === null ? null : `You have ${left} of ${perDay} left today. `;

function SendError({
	error,
	what,
}: {
	error: Error | null;
	what: "screenshot" | "video";
}) {
	// Stopped by the player: the progress says so.
	return error && error.name !== "AbortError" ? (
		<p className="text-destructive text-sm" role="alert">
			{sendErrorText(error, what)}
		</p>
	) : null;
}

/** The form as it is sent, or what is still missing. */
function complete(draft: ScreenshotDraft) {
	if (!draft.picture) {
		throw new Error("Choose a screenshot first.");
	}
	if (draft.year === null) {
		throw new Error("Pick the year it was taken first.");
	}
	const { file, still } = draft.picture;
	return { ...draft, file, still, year: draft.year };
}

/** Everything it needs is there; the still of a video is made after picking. */
const isComplete = ({ picture, problem, year }: ScreenshotDraft) =>
	!!picture?.size && picture.still !== null && !problem && year !== null;

/** Why this player can't send anything in now, or null. */
function refusalOf(mine: GalleryMySubmissions, videos: boolean): ReactNode {
	if (mine.ban) {
		return (
			<Notice>
				<p className="font-medium">
					You can't send in screenshots{videos ? " or videos" : null}.
				</p>
				<p className="text-muted-foreground">{mine.ban.reason}</p>
			</Notice>
		);
	}
	if (!mine.open) {
		return <Notice>Sending in screenshots is closed right now.</Notice>;
	}
	return leftToday(mine) === 0 ? (
		<Notice>
			You sent in {mine.limits.perDay} today, which is the limit. You can send
			more after midnight UTC.
		</Notice>
	) : null;
}

function sendLabel(pending: boolean, { percent, phase }: VideoUpload["state"]) {
	if (phase === "paused") {
		return "Go on sending";
	}
	if (!pending) {
		return "Send for review";
	}
	return phase === "sending" ? `Sending… ${percent}%` : "Sending…";
}

/**
 * "Send a screenshot": the picture on the left, year, caption, map and name
 * on the right. On a phone it is a drawer of half the screen: the picture first,
 * with the send button always in reach. With `map` it goes in that map's
 * gallery, and the form does not ask for one. With `videos` an mp4 may be sent
 * too: in parts, with its progress in the form.
 */
export function SubmitDialog({
	form,
	limits,
	map,
	onClose,
	onSent,
	open,
	path,
	videos,
}: {
	form: ReturnType<typeof useScreenshotDraft>;
	/** From `GET /status`; `GET /mine` has the same once it is read. */
	limits: ScreenshotLimits;
	/** Sent from this map's page. */
	map?: ScreenshotMap;
	onClose: () => void;
	/** The screenshot is with staff; the caller shows the player's list. */
	onSent: () => void;
	open: boolean;
	/** The page to come back to after signing in. */
	path?: string;
	/** An mp4 may be sent too. */
	videos: boolean;
}) {
	const id = useId();
	const queryClient = useQueryClient();
	const { data: me } = useMe();
	const mine = useQuery({ ...mySubmissionsQuery, enabled: open && !!me });
	const { draft } = form;
	const { goesTo, words } = destination(map);
	const upload = useVideoUpload();
	const what = isVideo(draft.picture) ? "video" : "screenshot";
	const send = useMutation({
		// Async, so a form that isn't complete shows as the request's error.
		mutationFn: async () => {
			const { still, ...shot } = complete(draft);
			return still
				? await upload.send({ ...shot, still })
				: await sendScreenshot({ ...shot, ...goesTo }, draft.key);
		},
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: mySubmissionsQuery.queryKey });
		},
		onSuccess: () => {
			form.clear();
			toast.success(`Sent. Staff will look at your ${what}.`);
			// Closed while it was being sent: the toast says enough.
			if (open) {
				onSent();
			}
		},
	});
	const left = mine.data ? leftToday(mine.data) : null;
	const perDay = mine.data?.limits.perDay ?? limits.perDay;
	const refusal = mine.data ? refusalOf(mine.data, videos) : null;
	const ready = !!left && !send.isPending && isComplete(draft);
	const change = (patch: Parameters<typeof form.edit>[0]) => {
		send.reset();
		form.edit(patch);
	};

	let body: ReactNode;
	let canSend = false;
	if (!me) {
		body = (
			<Notice>
				<p>Sign in so we can tell you when staff have looked at it.</p>
				<SteamSignInButton callbackURL={signInReturn(SUBMIT_HASH, path)} />
			</Notice>
		);
	} else if (mine.error) {
		body = (
			<QueryError
				className="bg-tint"
				error={mine.error}
				onRetry={mine.refetch}
				title="Couldn't open the form"
			/>
		);
	} else if (refusal) {
		body = refusal;
	} else {
		canSend = true;
		body = (
			<form
				className="grid gap-5 sm:grid-cols-2 sm:gap-6"
				id={id}
				onSubmit={(event) => {
					event.preventDefault();
					if (ready) {
						send.mutate();
					}
				}}
			>
				<PicturePicker
					disabled={send.isPending}
					onMeasured={form.measured}
					onPick={(file) => {
						send.reset();
						upload.forget();
						form.pick(file);
					}}
					onStill={form.still}
					onUnreadable={form.unreadable}
					picture={draft.picture}
					problem={draft.problem}
					rules={[
						...screenshotRules(mine.data?.limits ?? limits),
						...(videos ? VIDEO_RULES : []),
					]}
					videos={videos}
				/>
				<fieldset className="min-w-0 space-y-4" disabled={send.isPending}>
					<YearField
						disabled={send.isPending}
						onChange={(year) => change({ year })}
						value={draft.year}
					/>
					<Field>
						<FieldLabel className="justify-between" htmlFor={`${id}-caption`}>
							Caption
							<span className="font-normal text-muted-foreground text-xs">
								optional
							</span>
						</FieldLabel>
						<Input
							id={`${id}-caption`}
							maxLength={GALLERY_SUBMISSION_LIMITS.captionMax}
							onChange={(event) => change({ caption: event.target.value })}
							placeholder="What is happening here?"
							value={draft.caption}
						/>
					</Field>
					{map ? null : (
						<MapField
							onChange={(next) => change({ map: next })}
							value={draft.map}
						/>
					)}
					<Field className="justify-between" orientation="horizontal">
						<FieldLabel htmlFor={`${id}-name`}>{words.showName}</FieldLabel>
						<Switch
							checked={draft.showName}
							id={`${id}-name`}
							onCheckedChange={(showName) => change({ showName })}
						/>
					</Field>
					<p className="text-muted-foreground text-xs">
						{leftText(left, perDay)}
						By sending it you say that you{" "}
						{what === "video" ? "recorded" : "took"} it yourself. You get a
						notification when staff accept it or not.
					</p>
					<SendError error={send.error} what={what} />
				</fieldset>
				<VideoProgress upload={upload} />
			</form>
		);
	}

	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			open={open}
		>
			<DialogContent className={canSend ? "sm:max-w-3xl" : "sm:max-w-md"}>
				{/* Phone drawer: the pinned header takes the gap below it (pb, and
				    -mb so nothing moves), so the form scrolls out of sight there
				    instead of right under the description. */}
				<DialogHeader className="max-md:-mb-4 max-md:pb-4">
					<DialogTitle>
						{videos ? "Send a screenshot or video" : "Send a screenshot"}
					</DialogTitle>
					<DialogDescription>{words.description}</DialogDescription>
				</DialogHeader>
				{body}
				{canSend ? (
					<DialogFooter>
						{/* The phone's drawer has its own close button, and little room. */}
						<Button
							className="max-md:hidden"
							onClick={onClose}
							type="button"
							variant="ghost"
						>
							Cancel
						</Button>
						<Button disabled={!ready} form={id} type="submit">
							{sendLabel(send.isPending, upload.state)}
						</Button>
					</DialogFooter>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
