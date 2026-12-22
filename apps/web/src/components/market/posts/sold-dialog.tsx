"use client";

// Closing your own Outpost post (#1373): one tap on where it sold closes it,
// and "Skip and close" closes it without an answer. TF2 trades and titan
// trade posts share it.

import {
	type CloseAnswer,
	SOLD_VIA,
	SOLD_VIA_LABELS,
	SOLD_VIA_TEXT_MAX,
} from "@hype/contracts/trade-close";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useId, useState } from "react";

export function SoldDialog({
	description,
	onAnswer,
	onOpenChange,
	open,
	title,
}: {
	/** What closing does, under the title. */
	description?: string;
	/** Closes the post; an empty answer when they skipped the question. */
	onAnswer: (answer: CloseAnswer) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	title: string;
}) {
	const textId = useId();
	const [other, setOther] = useState(false);
	const [text, setText] = useState("");
	const setOpen = (next: boolean) => {
		onOpenChange(next);
		if (!next) {
			setOther(false);
			setText("");
		}
	};
	const answer = (value: CloseAnswer) => {
		setOpen(false);
		onAnswer(value);
	};
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					{description ? (
						<DialogDescription>{description}</DialogDescription>
					) : null}
				</DialogHeader>
				<fieldset className="min-w-0">
					<legend className="mb-2 font-medium text-sm">
						Where did it sell?
					</legend>
					<div className="grid grid-cols-2 gap-2">
						{SOLD_VIA.map((via) => (
							<Button
								aria-expanded={via === "other" ? other : undefined}
								className="h-auto min-h-9 whitespace-normal py-1.5"
								key={via}
								onClick={() =>
									via === "other" ? setOther(true) : answer({ soldVia: via })
								}
								size="sm"
								type="button"
								variant="secondary"
							>
								{SOLD_VIA_LABELS[via]}
							</Button>
						))}
					</div>
				</fieldset>
				{other ? (
					<form
						className="space-y-2"
						onSubmit={(event) => {
							event.preventDefault();
							answer({
								soldVia: "other",
								soldViaText: text.trim() || undefined,
							});
						}}
					>
						<Label htmlFor={textId}>Where? (optional)</Label>
						<div className="flex gap-2">
							<Input
								autoComplete="off"
								autoFocus
								id={textId}
								maxLength={SOLD_VIA_TEXT_MAX}
								onChange={(event) => setText(event.target.value)}
								value={text}
							/>
							<Button type="submit">Close</Button>
						</div>
					</form>
				) : null}
				<Button onClick={() => answer({})} type="button" variant="ghost">
					Skip and close
				</Button>
			</DialogContent>
		</Dialog>
	);
}
