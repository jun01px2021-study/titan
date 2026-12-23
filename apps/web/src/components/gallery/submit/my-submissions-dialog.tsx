"use client";

import type {
	GalleryMySubmissions,
	GallerySubmission,
} from "@hype/contracts/gallery-submissions-schemas";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOffIcon, Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { StatusPill, type Tone } from "@/components/admin/kit/status-pill";
import { ConfirmButton } from "@/components/core/confirm-button";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { deleteSubmission, leftToday, mySubmissionsQuery } from "./submissions";
import { MINE_HASH, signInReturn } from "./use-page-hash";

const STATUS: Record<
	GallerySubmission["status"],
	{ label: string; tone: Tone }
> = {
	accepted: { label: "Accepted", tone: "good" },
	pending: { label: "Waiting for staff", tone: "wait" },
	rejected: { label: "Not accepted", tone: "bad" },
};

/** The picture, small. A turned down file is deleted, so that one has none. */
export function SubmissionThumb({
	className,
	submission,
}: {
	className?: string;
	submission: Pick<
		GallerySubmission,
		"height" | "imageUrl" | "status" | "width"
	>;
}) {
	const [gone, setGone] = useState(submission.status === "rejected");
	return (
		<span
			className={`flex aspect-video shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint-strong text-muted-foreground ${className ?? ""}`}
		>
			{gone ? (
				<ImageOffIcon aria-hidden className="size-5" />
			) : (
				// biome-ignore lint/performance/noImgElement: a private file behind the API, for its sender and staff only
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a failed load, not an interaction
				<img
					alt=""
					className="size-full object-cover"
					height={submission.height}
					loading="lazy"
					onError={() => setGone(true)}
					src={submission.imageUrl}
					width={submission.width}
				/>
			)}
		</span>
	);
}

/** Delete a pending or turned down one, after a yes. One on the wall stays. */
function DeleteButton({
	deleting,
	onDelete,
	submission,
}: {
	deleting: boolean;
	onDelete: () => void;
	submission: GallerySubmission;
}) {
	const waiting = submission.status === "pending";
	return (
		<ConfirmButton
			className="-ml-2 text-muted-foreground"
			confirmLabel="Delete"
			description={
				waiting
					? "Staff won't see it, and the picture is deleted."
					: "It goes from your list."
			}
			destructive
			disabled={deleting}
			onConfirm={onDelete}
			size="xs"
			title="Delete this screenshot?"
			variant="ghost"
		>
			<Trash2Icon aria-hidden />
			{deleting ? "Deleting…" : "Delete"}
		</ConfirmButton>
	);
}

function Row({
	deleting,
	onAgain,
	onDelete,
	submission,
}: {
	deleting: boolean;
	/** Opens the form; missing while nothing can be sent. */
	onAgain?: () => void;
	onDelete: () => void;
	submission: GallerySubmission;
}) {
	const { label, tone } = STATUS[submission.status];
	return (
		<li className="flex gap-3 rounded-lg bg-tint p-2.5">
			<SubmissionThumb
				className="w-24 self-start sm:w-36"
				submission={submission}
			/>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
					<div className="min-w-0">
						<p className="line-clamp-2 break-words font-medium text-sm">
							{submission.caption ?? submission.map ?? "No caption"}
						</p>
						<p className="text-muted-foreground text-xs">
							From {submission.year}.{" "}
							<RelativeTime
								date={submission.createdAt}
								prefix="Sent"
								withTitle
							/>
						</p>
					</div>
					<StatusPill tone={tone}>{label}</StatusPill>
				</div>
				{submission.status === "accepted" && submission.galleryKey ? (
					// A full load: the wall opens the picture its address names.
					<a
						className="inline-block rounded-md font-medium text-brand-text text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
						href={`/weare?photo=${encodeURIComponent(submission.galleryKey)}`}
					>
						View on the wall
					</a>
				) : null}
				{submission.status === "rejected" ? (
					<p className="break-words text-sm">
						{submission.rejectReason}
						{onAgain ? (
							<>
								{" "}
								<button
									className="rounded-md font-medium text-brand-text underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
									onClick={onAgain}
									type="button"
								>
									Send a new one
								</button>
							</>
						) : null}
					</p>
				) : null}
				{submission.status === "accepted" ? null : (
					<DeleteButton
						deleting={deleting}
						onDelete={onDelete}
						submission={submission}
					/>
				)}
			</div>
		</li>
	);
}

function summary(mine: GalleryMySubmissions | undefined): string {
	if (!mine) {
		return "The screenshots you sent in, and what staff said.";
	}
	if (mine.ban) {
		return `You can't send in screenshots. ${mine.ban.reason}`;
	}
	if (!mine.open) {
		return "Sending in screenshots is closed right now.";
	}
	return `You have ${leftToday(mine)} of ${mine.limits.perDay} left today.`;
}

/** "My submissions": what the player sent in, newest first, with its answer. */
export function MySubmissionsDialog({
	onClose,
	onSubmit,
	open,
}: {
	onClose: () => void;
	/** Opens the form; missing while the feature is off. */
	onSubmit?: () => void;
	open: boolean;
}) {
	const { data: me } = useMe();
	const mine = useQuery({ ...mySubmissionsQuery, enabled: open && !!me });
	const queryClient = useQueryClient();
	const remove = useMutation({
		mutationFn: deleteSubmission,
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: () =>
			queryClient.invalidateQueries({ queryKey: mySubmissionsQuery.queryKey }),
		onSuccess: () => toast.success("Deleted."),
	});
	const canSend = mine.data?.open && !mine.data.ban && leftToday(mine.data) > 0;
	const send = canSend ? onSubmit : undefined;
	let body: ReactNode;
	if (me) {
		body = (
			<QueryState
				empty={
					<p className="rounded-lg bg-tint p-6 text-center text-muted-foreground text-sm">
						You have not sent in a screenshot yet.
					</p>
				}
				error={mine.error}
				isEmpty={!mine.data?.items.length}
				loading={mine.isPending}
				onRetry={mine.refetch}
				skeleton={<SkeletonList className="h-24" count={3} />}
			>
				<ul className="space-y-2">
					{mine.data?.items.map((submission) => (
						<Row
							deleting={remove.isPending && remove.variables === submission.id}
							key={submission.id}
							onAgain={send}
							onDelete={() => remove.mutate(submission.id)}
							submission={submission}
						/>
					))}
				</ul>
			</QueryState>
		);
	} else {
		body = <SteamSignInButton callbackURL={signInReturn(MINE_HASH)} />;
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
			<DialogContent className="sm:max-w-2xl">
				{/* As in the send form: the list scrolls out of sight below the
				    pinned header on a phone, not right under its words. */}
				<DialogHeader className="max-md:-mb-4 max-md:pb-4">
					<DialogTitle>My submissions</DialogTitle>
					<DialogDescription>
						{me ? summary(mine.data) : "Sign in to see what you sent in."}
					</DialogDescription>
				</DialogHeader>
				{body}
				{send ? (
					<DialogFooter>
						<Button onClick={send} type="button">
							Send a screenshot
						</Button>
					</DialogFooter>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
