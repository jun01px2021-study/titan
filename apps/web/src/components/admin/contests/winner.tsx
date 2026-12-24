"use client";

import type { ContestType } from "@hype/contracts/art-contests";
import type {
	Contest,
	ContestDetail,
	ContestEntryRef,
	ContestWinner,
} from "@hype/contracts/art-contests-schemas";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ConfirmButton } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";
import { formatViewerDateTime } from "@/lib/utc";

import { STAFF_CONTESTS_KEY, STAFF_CONTESTS_PATH } from "./queries";

/** What confirming does, said before staff press it. */
const EFFECT: Record<ContestType, string> = {
	avatarFrame:
		"The picture becomes an avatar frame in the shop, and the winner gets one. The winner is told.",
	banner:
		"The picture goes on the home page and takes the place of the home page alert that is there now. The winner is told.",
};

/** Confirms the leading entry; the server refuses when another one leads. */
function ConfirmWinner({
	contest,
	winner,
}: {
	contest: Contest;
	winner: ContestWinner;
}) {
	const queryClient = useQueryClient();
	const { entry } = winner;
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: STAFF_CONTESTS_KEY });
	const confirm = useMutation({
		mutationFn: () =>
			api.post<ContestDetail>(`${STAFF_CONTESTS_PATH}/${contest.id}/confirm`, {
				entryId: entry.id,
			} satisfies ContestEntryRef),
		onError: (error) => {
			toast.error(errorMessage(error));
			refresh();
		},
		onSuccess: () => {
			toast.success("Confirmed. The art is on the site now.");
			refresh();
		},
	});
	return (
		<ConfirmButton
			busy={confirm.isPending}
			className="h-10 px-4"
			confirmLabel="Confirm"
			description={EFFECT[contest.type]}
			label={`Confirm ${entry.title} as the winner`}
			onConfirm={() => confirm.mutate()}
			size="default"
			title={`Confirm ${entry.title} by ${entry.author.name}?`}
			variant="default"
		>
			Confirm the winner
		</ConfirmButton>
	);
}

/** Who won a finished contest, and the step an admin still has to take. */
export function ContestResult({
	canConfirm,
	contest,
}: {
	canConfirm: boolean;
	contest: Contest;
}) {
	const { winner } = contest;
	if (!winner) {
		return (
			<p className="text-muted-foreground text-sm">Nobody won: no entries.</p>
		);
	}
	const { confirmedAt, entry } = winner;
	let next = "An admin still has to confirm the winner.";
	if (confirmedAt) {
		next = `Confirmed ${formatViewerDateTime(confirmedAt)}.`;
	} else if (entry.mine) {
		next = "This is your own entry, so another admin has to confirm it.";
	}
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tint p-3">
			<div className="min-w-0 text-sm">
				<p className="break-words font-medium">
					{entry.title} by {entry.author.name}
					{entry.votes === null ? "" : `, ${countLabel(entry.votes, "vote")}`}
				</p>
				<p className="text-muted-foreground">{next}</p>
			</div>
			{canConfirm && !confirmedAt && !entry.mine ? (
				<ConfirmWinner contest={contest} winner={winner} />
			) : null}
		</div>
	);
}
