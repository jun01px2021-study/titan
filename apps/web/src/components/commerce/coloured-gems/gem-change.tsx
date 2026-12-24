"use client";

import {
	COLOURED_GEM_CHANGE_RATE,
	COLOURED_GEMS,
	GEM_COLOURS,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemChange,
	ColouredGemChangeInput,
	ColouredGemSummary,
} from "@hype/contracts/coloured-gems";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";

import { toastError } from "@/components/commerce/use-api-error";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { SectionTitle } from "@/components/site/section-title";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { changeQuote, gemsOf, mostFor } from "./gem-math";
import { useRefreshColouredGems } from "./use-coloured-gems";

const gems = (count: number, colour: GemColour) =>
	countLabel(count, `${colour} gem`);

function useChange(onDone: () => void) {
	const refresh = useRefreshColouredGems();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (body: ColouredGemChangeInput) =>
			api.post<ColouredGemChange>("/api/commerce/coloured-gems/change", body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			refresh();
		},
		onSuccess: (res, body) => {
			attempt.reset();
			toast.success(
				`${gems(res.spent, body.from)} changed into ${gems(res.got, body.to)}.`
			);
			onDone();
			refresh();
		},
	});
}

/** Change gems of one colour into another: three for one, never back into gems. */
export function GemChange({ summary }: { summary: ColouredGemSummary }) {
	const id = useId();
	const [from, setFrom] = useState<GemColour>("red");
	const [to, setTo] = useState<GemColour>("blue");
	const [typed, setTyped] = useState("");
	const change = useChange(() => setTyped(""));
	const { balance } = gemsOf(summary, from);
	const most = mostFor(balance);
	const quote = changeQuote(typed, balance);
	const colours = GEM_COLOURS.map((colour) => ({
		label: COLOURED_GEMS[colour].name,
		note: `You have ${gemsOf(summary, colour).balance}`,
		value: colour,
	}));

	/** Picking the colour of the other side swaps the two. */
	const pick = (side: "from" | "to", colour: GemColour) => {
		if (side === "from") {
			setTo(colour === to ? from : to);
			setFrom(colour);
		} else {
			setFrom(colour === from ? to : from);
			setTo(colour);
		}
	};

	let line = `You need ${gems(COLOURED_GEM_CHANGE_RATE, from)} for 1 ${to} gem. You have ${balance}.`;
	if (quote) {
		line = `Costs ${gems(quote.cost, from)}. You will have ${balance - quote.cost} left.`;
	} else if (most > 0) {
		line = `You can get up to ${gems(most, to)}.`;
	}
	return (
		<section aria-labelledby={`${id}-title`} className="space-y-3">
			<SectionTitle
				hint={`${COLOURED_GEM_CHANGE_RATE} gems of one colour change into 1 of another. This does not count for the daily limits.`}
				id={`${id}-title`}
			>
				Change colour
			</SectionTitle>
			<div className="grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-from`}>From</Label>
					<OptionSelect
						id={`${id}-from`}
						onValueChange={(colour) => pick("from", colour)}
						options={colours}
						value={from}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-to`}>To</Label>
					<OptionSelect
						id={`${id}-to`}
						onValueChange={(colour) => pick("to", colour)}
						options={colours}
						value={to}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-amount`}>How many you get</Label>
					<Input
						aria-describedby={`${id}-line`}
						aria-invalid={typed !== "" && !quote}
						id={`${id}-amount`}
						inputMode="numeric"
						onChange={(event) => setTyped(event.target.value)}
						placeholder="0"
						value={typed}
					/>
				</div>
				<ConfirmDialog
					confirmLabel="Change"
					description={
						quote
							? `You pay ${gems(quote.cost, from)}. This cannot be undone.`
							: undefined
					}
					onConfirm={() => {
						if (quote) {
							change.mutate({ amount: quote.amount, from, to });
						}
					}}
					title={quote ? `Get ${gems(quote.amount, to)}?` : "Change colour"}
					trigger={<Button busy={change.isPending} disabled={!quote} />}
				>
					{change.isPending ? "Changing…" : "Change"}
				</ConfirmDialog>
				<p
					className="text-muted-foreground text-sm sm:col-span-full"
					id={`${id}-line`}
					role="status"
				>
					{line}
				</p>
			</div>
		</section>
	);
}
