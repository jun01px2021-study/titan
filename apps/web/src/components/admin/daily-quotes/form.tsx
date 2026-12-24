"use client";

import {
	DAILY_QUOTE_LIMITS,
	type DailyQuoteInput,
	type StaffDailyQuote,
} from "@hype/contracts/daily-quotes";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { useId, useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";

import { quoteDraftErrors, quoteDraftOf, quoteInputOf } from "./draft";

const HINTS = {
	speaker: "The character who says it, such as Medic.",
	text: `A line really spoken in TF2, up to ${DAILY_QUOTE_LIMITS.text} characters, without quote marks.`,
};

/**
 * Add a quote, or change `quote` (/admin/daily-quotes, titantf/titan#195). A
 * dialog on a computer, a drawer on a phone. Mount it when it opens: the
 * fields start from `quote` once.
 */
export function DailyQuoteForm({
	busy,
	onClose,
	onSave,
	quote,
}: {
	busy: boolean;
	onClose: () => void;
	onSave: (input: DailyQuoteInput) => void;
	quote?: StaffDailyQuote;
}) {
	const id = useId();
	const ids = {
		enabled: `${id}-enabled`,
		speaker: `${id}-speaker`,
		text: `${id}-text`,
	};
	const [draft, setDraft] = useState(() => quoteDraftOf(quote));
	const form = useFormErrors();
	const checks = () => {
		const errors = quoteDraftErrors(draft);
		return { [ids.speaker]: errors.speaker, [ids.text]: errors.text };
	};
	const field = (name: "speaker" | "text", label: string) => (
		<Field>
			<FieldLabel htmlFor={ids[name]}>{label}</FieldLabel>
			<Input
				autoComplete="off"
				id={ids[name]}
				maxLength={DAILY_QUOTE_LIMITS[name]}
				onChange={(e) => {
					const { value } = e.target;
					setDraft((d) => ({ ...d, [name]: value }));
					form.clear(ids[name]);
				}}
				required
				value={draft[name]}
				{...form.invalid(ids[name])}
			/>
			{form.error(ids[name]) ?? (
				<FieldDescription>{HINTS[name]}</FieldDescription>
			)}
		</Field>
	);
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent>
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(() => onSave(quoteInputOf(draft)), checks)}
				>
					<DialogHeader>
						<DialogTitle>{quote ? "Edit quote" : "Add a quote"}</DialogTitle>
						<DialogDescription>
							{quote?.today
								? "Players see this quote today. Your change counts from the next day."
								: "It gets its own day before any quote comes back."}
						</DialogDescription>
					</DialogHeader>
					{field("text", "Quote")}
					{field("speaker", "Speaker")}
					<div className="flex min-h-10 items-center gap-3">
						<Switch
							checked={draft.enabled}
							id={ids.enabled}
							onCheckedChange={(enabled) =>
								setDraft((d) => ({ ...d, enabled }))
							}
						/>
						<Label htmlFor={ids.enabled}>Use this quote</Label>
					</div>
					<DialogFooter>
						<Button onClick={onClose} type="button" variant="outline">
							Cancel
						</Button>
						<Button busy={busy} type="submit">
							{busy ? "Saving…" : "Save"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
