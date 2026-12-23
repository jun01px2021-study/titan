"use client";

import { Button, buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import { CreditWords } from "./credit-words";
import type { DisplayState } from "./hub-model";
import { holdingWords, takeWords } from "./take-words";
import type { HubActions, HubContract } from "./types";

/** A visitor's button: sign in, and come back to the contracts. */
function SignInToTake({ compact, words }: { compact: boolean; words: string }) {
	const text = compact ? "Sign in" : words;
	return (
		<a
			aria-label={words}
			className={cn(
				buttonVariants({ size: compact ? "sm" : "lg", variant: "outline" }),
				// A narrow card wraps the words instead of running over the edge.
				!compact && "h-auto min-h-9 w-full whitespace-normal py-2 text-center"
			)}
			href={steamSignInUrl("/contracts")}
		>
			{text}
		</a>
	);
}

/** Said instead of the button while the player holds another contract. */
function HoldingNote({
	compact,
	holding,
}: {
	compact: boolean;
	holding: string;
}) {
	const words = holdingWords(holding);
	return compact ? (
		<p className="text-muted-foreground text-xs" title={words}>
			One at a time
		</p>
	) : (
		<p className="text-muted-foreground text-sm">{words}</p>
	);
}

/** The two sizes of the button: across a card, or small at the end of a row. */
const LOOK = {
	card: { box: "space-y-2", button: "w-full", size: "lg" },
	row: { box: "flex flex-col items-end gap-1", button: "", size: "sm" },
} as const;

/**
 * Take a job, side or class contract off the board. The confirm (a drawer on
 * a phone) says the time limit and what dropping costs first. A refusal is
 * shown under the card's button in the server's words; the hub that comes
 * back with it may lock the card, whose reason is then on its clock strip.
 * `compact` is the small button of a row in the list view (#990).
 */
export function TakeAction({
	contract,
	state,
	signedIn,
	holding,
	pending,
	onTake,
	compact = false,
}: {
	contract: HubContract;
	state: DisplayState;
	signedIn: boolean;
	/** Name of the contract the player has open (one at a time), or null. */
	holding: string | null;
	pending: boolean;
	onTake: HubActions["onTake"];
	compact?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const words = takeWords(contract);
	if (!signedIn) {
		return state === "offered" ? (
			<SignInToTake compact={compact} words={words.signIn} />
		) : null;
	}
	const refusal = error ? (
		<p className="text-destructive text-sm" role="alert">
			{error}
		</p>
	) : null;
	if (state !== "offered") {
		return refusal;
	}
	if (holding) {
		return <HoldingNote compact={compact} holding={holding} />;
	}
	const look = compact ? LOOK.row : LOOK.card;
	const word = compact ? "Take" : words.button;
	const label = pending ? "Taking…" : word;
	const take = async () => {
		setError(await onTake(contract.id));
	};
	return (
		<div className={look.box}>
			<Button
				aria-label={compact ? `Take ${contract.name}` : undefined}
				busy={pending}
				className={look.button}
				onClick={() => {
					setError(null);
					setOpen(true);
				}}
				size={look.size}
				variant="outline"
			>
				{label}
			</Button>
			{refusal}
			<ConfirmDialog
				confirmLabel={words.button}
				description={
					<CreditWords
						amounts={[
							contract.lateFeeCents,
							contract.dropFees?.startCents ?? 0,
							contract.dropFees?.overdueCents ?? 0,
						]}
						text={words.description}
					/>
				}
				onConfirm={take}
				onOpenChange={setOpen}
				open={open}
				title={words.title}
			/>
		</div>
	);
}
