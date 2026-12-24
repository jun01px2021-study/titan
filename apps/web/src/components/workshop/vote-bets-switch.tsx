"use client";

import type { VoteBetsSwitch as BetsSwitch } from "@hype/contracts/vote-bets";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { CoinsIcon } from "lucide-react";
import { ConfirmButton } from "@/components/core/confirm-button";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { errorMessage } from "./client";

/** Staff turn the bets on a vote on or off (#397). Off asks first. */
export function VoteBetsSwitch({
	on,
	onChanged,
	voteId,
}: {
	on: boolean;
	onChanged: () => void;
	voteId: string;
}) {
	const change = useMutation({
		mutationFn: (next: boolean) =>
			api.put<BetsSwitch>(`/api/workshop/votes/${voteId}/bets`, {
				on: next,
			}),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (state) => {
			toast.success(state.on ? "Bets are on." : "Bets are off.");
			onChanged();
		},
	});
	if (on) {
		return (
			<ConfirmButton
				busy={change.isPending}
				confirmLabel="Turn bets off"
				description="Every player gets their Lucky Coins back."
				destructive
				onConfirm={() => change.mutate(false)}
				title="Turn bets off?"
			>
				<CoinsIcon />
				Turn bets off
			</ConfirmButton>
		);
	}
	return (
		<Button
			busy={change.isPending}
			onClick={() => change.mutate(true)}
			size="sm"
			variant="outline"
		>
			<CoinsIcon />
			Turn bets on
		</Button>
	);
}
