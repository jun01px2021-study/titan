"use client";

import { GALLERY_SUBMISSION_LIMITS } from "@hype/contracts/gallery-submissions";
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
	screenshotRules,
	sendErrorText,
	sendScreenshot,
} from "./submissions";
import { SUBMIT_HASH, signInReturn } from "./use-page-hash";
import type { useScreenshotDraft } from "./use-screenshot-draft";
import { YearField } from "./year-field";

/** A sentence in place of the form: signed out, stopped, or enough for today. */
function Notice({ children }: { children: ReactNode }) {
	return (
		<div className="space-y-3 rounded-lg bg-tint p-4 text-sm">{children}</div>
	);
}

/**
 * "Send a screenshot": the picture on the left, year, caption, map and name
 * on the right. On a phone it is a drawer of half the screen: the picture first,
 * with the send button always in reach.
 */
export function SubmitDialog({
	form,
	limits,
	onClose,
	onSent,
	open,
}: {
	form: ReturnType<typeof useScreenshotDraft>;
	/** From `GET /status`; `GET /mine` has the same once it is read. */
	limits: ScreenshotLimits;
	onClose: () => void;
	/** The screenshot is with staff; the caller shows the player's list. */
	onSent: () => void;
	open: boolean;
}) {
	const id = useId();
	const queryClient = useQueryClient();
	const { data: me } = useMe();
	const mine = useQuery({ ...mySubmissionsQuery, enabled: open && !!me });
	const { draft } = form;
	const send = useMutation({
		mutationFn: () => {
			if (!draft.picture) {
				throw new Error("Choose a screenshot first.");
			}
			if (draft.year === null) {
				throw new Error("Pick the year it was taken first.");
			}
			return sendScreenshot(
				{ ...draft, file: draft.picture.file, year: draft.year },
				draft.key
			);
		},
		onSettled: () =>
			queryClient.invalidateQueries({ queryKey: mySubmissionsQuery.queryKey }),
		onSuccess: () => {
			form.clear();
			toast.success("Sent. Staff will look at your screenshot.");
			// Closed while it was being sent: the toast says enough.
			if (open) {
				onSent();
			}
		},
	});
	const left = mine.data ? leftToday(mine.data) : null;
	const perDay = mine.data?.limits.perDay ?? limits.perDay;
	const ready =
		!!draft.picture?.size &&
		!draft.problem &&
		draft.year !== null &&
		!!left &&
		!send.isPending;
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
				<SteamSignInButton callbackURL={signInReturn(SUBMIT_HASH)} />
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
	} else if (mine.data?.ban) {
		body = (
			<Notice>
				<p className="font-medium">You can't send in screenshots.</p>
				<p className="text-muted-foreground">{mine.data.ban.reason}</p>
			</Notice>
		);
	} else if (mine.data && !mine.data.open) {
		body = <Notice>Sending in screenshots is closed right now.</Notice>;
	} else if (left === 0) {
		body = (
			<Notice>
				You sent in {perDay} today, which is the limit. You can send more after
				midnight UTC.
			</Notice>
		);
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
						form.pick(file);
					}}
					onUnreadable={form.unreadable}
					picture={draft.picture}
					problem={draft.problem}
					rules={screenshotRules(mine.data?.limits ?? limits)}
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
					<MapField onChange={(map) => change({ map })} value={draft.map} />
					<Field className="justify-between" orientation="horizontal">
						<FieldLabel htmlFor={`${id}-name`}>
							Show my name on the wall
						</FieldLabel>
						<Switch
							checked={draft.showName}
							id={`${id}-name`}
							onCheckedChange={(showName) => change({ showName })}
						/>
					</Field>
					<p className="text-muted-foreground text-xs">
						{left === null
							? null
							: `You have ${left} of ${perDay} left today. `}
						By sending it you say that you took it yourself. You get a
						notification when staff accept it or not.
					</p>
					{send.error ? (
						<p className="text-destructive text-sm" role="alert">
							{sendErrorText(send.error)}
						</p>
					) : null}
				</fieldset>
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
					<DialogTitle>Send a screenshot</DialogTitle>
					<DialogDescription>
						It joins the We Are Titan wall after staff accept it.
					</DialogDescription>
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
							{send.isPending ? "Sending…" : "Send for review"}
						</Button>
					</DialogFooter>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
