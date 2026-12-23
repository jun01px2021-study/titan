"use client";

import { useMutation } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import {
	isAdultGateClosed,
	withAdultCheck,
} from "@/components/age/adult-check";
import { showPlayReward } from "@/components/arcade/play-reward";
import { toast } from "@/lib/toast";
import type { OpeningSession } from "./chest-reel/opening-dialog";
import { readSkipRoll, writeSkipRoll } from "./chest-reel/skip-roll";
import { toastError, useInvalidateInventory } from "./hooks";
import { type ChestOpening, openChests } from "./open-chests";

/* The reel loads with the first chest. */
const OpeningDialog = dynamic(
	() => import("./chest-reel/opening-dialog").then((m) => m.OpeningDialog),
	{ ssr: false }
);

/**
 * Opening chests, wherever it starts (the Chests view, an item's inspect
 * window): the 18+ question when it was not answered yet, the opening, the
 * reel with what came out, and the XP it paid. Render `layer` once, outside
 * any dialog that closes when the opening starts.
 */
export function useChestOpening({
	next,
	onOpened,
}: {
	/** What "Open another" opens, given the chests just opened. */
	next: (opened: ReadonlySet<string>) => ChestOpening | undefined;
	/** Runs when the server answered, before the lists are refreshed. */
	onOpened?: () => void;
}): { busy: boolean; layer: ReactNode; open: (what: ChestOpening) => void } {
	const invalidate = useInvalidateInventory();
	const [session, setSession] = useState<OpeningSession | null>(null);
	const [skipRoll, setSkipRoll] = useState(readSkipRoll);

	const opening = useMutation({
		mutationFn: ({ pick, reelChestId }: ChestOpening) =>
			withAdultCheck(
				() => openChests(pick, skipRoll ? undefined : reelChestId),
				"arcade"
			),
		onError: (error) => {
			if (!isAdultGateClosed(error)) {
				toastError(error);
			}
		},
		onSuccess: async ({ all, errors, fillers, play }) => {
			if (all.length > 0) {
				setSession({ fillers, results: all });
				onOpened?.();
			}
			showPlayReward(play);
			if (errors.length) {
				toast.error(
					`${errors.length} ${errors.length === 1 ? "chest" : "chests"} could not be opened`,
					{ description: errors[0] }
				);
			}
			await invalidate();
		},
	});

	// Never one that was just opened: the list may still be refreshing behind
	// the dialog.
	const another = session
		? next(new Set(session.results.map((r) => r.chestId)))
		: undefined;

	return {
		busy: opening.isPending,
		layer: session ? (
			<OpeningDialog
				busy={opening.isPending}
				key={session.results[0]?.inventoryId}
				onClose={() => setSession(null)}
				onOpenAnother={another ? () => opening.mutate(another) : undefined}
				onSkipRollChange={(value) => {
					setSkipRoll(value);
					writeSkipRoll(value);
				}}
				session={session}
				skipRoll={skipRoll}
			/>
		) : null,
		open: (what) => opening.mutate(what),
	};
}
