"use client";

import { CONTEST_PICTURE } from "@hype/contracts/art-contests";
import type {
	ContestDetail,
	ContestRemoved,
	MyContestEntry,
} from "@hype/contracts/art-contests-schemas";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { api, errorMessage } from "@/lib/api-client";
import { removeUpload } from "@/lib/media-upload";
import { toast } from "@/lib/toast";

import { contestKey, contestPath } from "./contest-queries";

/* Most visitors only look: the form loads when it opens. */
const EntryDialog = dynamic(
	() => import("./entry-dialog").then((m) => m.EntryDialog),
	{ ssr: false }
);

const TOUCH = "pointer-coarse:h-11 max-sm:h-11";

function Panel({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="space-y-3 rounded-2xl bg-card p-4 md:p-5">
			<h2 className="font-semibold text-base">{title}</h2>
			{children}
		</section>
	);
}

/** The picture that is in the contest, with change and take back. */
function StandingEntry({
	contest,
	entry,
	onChange,
}: {
	contest: ContestDetail;
	entry: MyContestEntry;
	onChange: () => void;
}) {
	const queryClient = useQueryClient();
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: contestKey(contest.id) });
	const withdraw = useMutation({
		mutationFn: () =>
			api.delete<ContestRemoved>(`${contestPath(contest.id)}/entry`),
		onError: (error) => {
			toast.error(errorMessage(error));
			refresh();
		},
		onSuccess: () => {
			toast.success("Your picture is out of the contest.");
			// Its file is of no more use. Failing at that changes nothing here.
			removeUpload(entry.uploadId).catch(() => undefined);
			refresh();
		},
	});
	const wide = contest.type === "banner";
	return (
		<Panel title="Your picture is in">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center">
				{/* biome-ignore lint/performance/noImgElement: a player's upload, served from the media storage */}
				<img
					alt={entry.title}
					className={cn(
						"rounded-xl bg-tint",
						wide
							? "aspect-[16/7] w-full object-cover sm:w-64"
							: "aspect-square w-32 object-contain"
					)}
					height={wide ? 280 : 256}
					src={entry.url}
					width={wide ? 640 : 256}
				/>
				<div className="min-w-0 space-y-3">
					<p className="break-words font-medium">{entry.title}</p>
					<div className="flex flex-wrap gap-2">
						<Button className={TOUCH} onClick={onChange} variant="secondary">
							Change
						</Button>
						<ConfirmButton
							busy={withdraw.isPending}
							className={TOUCH}
							confirmLabel="Take it back"
							description="Your picture leaves the contest and is deleted. You can send in another one until voting starts."
							destructive
							label="Take your picture back"
							onConfirm={() => withdraw.mutate()}
							size="default"
							title="Take your picture back?"
							variant="ghost"
						>
							Take it back
						</ConfirmButton>
					</div>
				</div>
			</div>
		</Panel>
	);
}

/**
 * The viewer's own part in a contest: send in a picture while that is open,
 * change it or take it back, or read why staff removed it.
 */
export function MyEntryPanel({
	contest,
	signedIn,
}: {
	contest: ContestDetail;
	signedIn: boolean;
}) {
	const [open, setOpen] = useState(false);
	const { myEntry, phase, type } = contest;
	const submitting = phase === "submissions";
	const removed = myEntry?.removedReason ?? null;
	if (!submitting) {
		return removed === null ? null : (
			<Panel title="Your picture was removed">
				<p className="break-words text-sm">Reason: {removed}</p>
			</Panel>
		);
	}
	const dialog = open ? (
		<EntryDialog contest={contest} onClose={() => setOpen(false)} />
	) : null;
	if (myEntry && removed === null) {
		return (
			<>
				<StandingEntry
					contest={contest}
					entry={myEntry}
					onChange={() => setOpen(true)}
				/>
				{dialog}
			</>
		);
	}
	const send = signedIn ? (
		<Button className={TOUCH} onClick={() => setOpen(true)}>
			{removed === null ? "Send in your picture" : "Send in another picture"}
		</Button>
	) : (
		<SteamSignInButton
			callbackURL={`/contests/${contest.id}`}
			label="Sign in to send in a picture"
		/>
	);
	return (
		<Panel
			title={removed === null ? "Send in your art" : "Your picture was removed"}
		>
			{removed === null ? null : (
				<p className="break-words text-sm">Reason: {removed}</p>
			)}
			<p className="max-w-prose text-muted-foreground text-sm">
				{CONTEST_PICTURE[type].note} You can send in one picture and change it
				until voting starts.
			</p>
			{send}
			{dialog}
		</Panel>
	);
}
