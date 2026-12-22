"use client";

// The Wants side's kind that is not an item: offers in the trader's own
// words. The item kind is the shared item picker in want-dialog.tsx.

import { MAX_OFFERS_TEXT, tradeTextSchema } from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { type FormEvent, type ReactNode, useState } from "react";

import type { DraftWant } from "./post-draft";

const offersSchema = tradeTextSchema(MAX_OFFERS_TEXT, 1);

function Problem({ children }: { children: ReactNode }) {
	return children ? (
		<p className="text-destructive text-sm" role="alert">
			{children}
		</p>
	) : null;
}

export function OffersWant({ onPick }: { onPick: (want: DraftWant) => void }) {
	const [text, setText] = useState("");
	const [problem, setProblem] = useState("");
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const checked = offersSchema.safeParse(text);
		if (!checked.success) {
			setProblem(checked.error.issues[0]?.message ?? "Write what you take.");
			return;
		}
		onPick({ kind: "offers", text: checked.data });
	};
	return (
		<form className="space-y-3" onSubmit={submit}>
			<Input
				aria-label="What offers you take"
				autoFocus
				maxLength={MAX_OFFERS_TEXT}
				onChange={(event) => setText(event.target.value)}
				placeholder="Offers, any craft hat, unusual overpay"
				value={text}
			/>
			<Problem>{problem}</Problem>
			<Button disabled={!text.trim()} type="submit">
				Add offers
			</Button>
		</form>
	);
}
