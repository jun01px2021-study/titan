"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState } from "react";

import { QueryError, SkeletonList } from "@/components/site/query-state";
import { useAttemptKey } from "@/lib/attempt-keys";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { useAddPlayers } from "./group-actions";
import { TOUCH } from "./group-picture";
import { type ChatCard, useGroupMembers } from "./group-queries";
import { addedText, seatsLeft } from "./group-text";
import { type PickablePlayer, PlayerPicker } from "./player-picker";

/** The owner of a group adds players to it. Mount it open. */
export function AddPlayersDialog({
	chat,
	onClose,
}: {
	chat: ChatCard;
	onClose: () => void;
}) {
	const members = useGroupMembers(chat);
	const [players, setPlayers] = useState<PickablePlayer[]>([]);
	const attempt = useAttemptKey();
	const add = useAddPlayers(chat);
	const close = () => {
		if (!add.isPending) {
			onClose();
		}
	};
	const send = () => {
		const picked = players.map(({ steamId }) => steamId);
		add.mutate(
			{ key: attempt.keyFor({ id: chat.id, picked }), players: picked },
			{
				onError: (error) => {
					attempt.settle(error);
				},
				onSuccess: (result) => {
					const names = new Map(
						players.map((player) => [player.steamId, player.name])
					);
					toast.success(addedText(result, names));
					onClose();
				},
			}
		);
	};

	const { data } = members;
	const seats = data ? seatsLeft(data.items.length, data.invited.length) : 0;
	const body = () => {
		if (!data) {
			return members.error ? (
				<QueryError error={members.error} onRetry={() => members.refetch()} />
			) : (
				<div className="space-y-2">
					<SkeletonList className="h-10 rounded-lg" count={4} />
				</div>
			);
		}
		if (seats === 0) {
			return (
				<p className="py-4 text-center text-muted-foreground text-sm">
					The group is full. Open invites count too.
				</p>
			);
		}
		return (
			<PlayerPicker
				exclude={
					new Set([
						...data.items.map(({ player }) => player.steamId),
						...data.invited.map(({ steamId }) => steamId),
					])
				}
				max={seats}
				onChange={setPlayers}
				picked={players}
			/>
		);
	};

	return (
		<Dialog onOpenChange={(open) => (open ? undefined : close())} open>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle className="truncate pr-8">
						Add players to {chat.name}
					</DialogTitle>
					<DialogDescription>
						{data
							? `Room for ${countLabel(seats, "more player")}. New players see only messages sent after they join.`
							: "New players see only messages sent after they join."}
					</DialogDescription>
				</DialogHeader>
				{body()}
				<DialogFooter>
					<Button
						className={TOUCH}
						disabled={add.isPending}
						onClick={close}
						variant="outline"
					>
						Cancel
					</Button>
					<Button
						busy={add.isPending}
						className={TOUCH}
						disabled={players.length === 0}
						onClick={send}
					>
						{add.isPending ? "Adding…" : "Add"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
