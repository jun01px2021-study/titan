"use client";

// Accept or decline with a reason, where the thing itself is shown: the two
// buttons are there at once, and pressing one opens its reason below them.
import { STAFF_VOTE_LIMITS } from "@hype/contracts/staff-votes";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { CheckIcon, XIcon } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

const MAX = 1000;
const MIN = STAFF_VOTE_LIMITS.minReason;

export type Answer = "accept" | "decline";

export interface AnswerText {
	/** What happens after "Accept". */
	accept: string;
	busy: string;
	/** What happens after "Decline". */
	decline: string;
	/** Who sees the answer, and whether it can change. */
	hint: string;
	/** What the two buttons are for, over them. */
	label: string;
	submit: string;
}

export function AnswerForm({
	blocked,
	onAnswer,
	pending,
	text,
}: {
	/** Why it can't be accepted now; it can still be declined. */
	blocked: string | null;
	onAnswer: (choice: Answer, reason: string) => void;
	pending: boolean;
	text: AnswerText;
}) {
	const id = useId();
	const field = useRef<HTMLTextAreaElement>(null);
	const [picked, setPicked] = useState<Answer | null>(null);
	const [reason, setReason] = useState("");
	const trimmed = reason.trim();
	// It can get blocked while the form is open.
	const choice = blocked && picked === "accept" ? null : picked;
	useEffect(() => {
		if (choice) {
			field.current?.focus();
		}
	}, [choice]);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (choice && trimmed.length >= MIN) {
			onAnswer(choice, trimmed);
		}
	};
	const pick = (next: Answer) => setPicked(choice === next ? null : next);
	return (
		<form className="grid gap-3" onSubmit={submit}>
			<p className="font-medium text-sm" id={`${id}-label`}>
				{text.label}
			</p>
			{/* biome-ignore lint/a11y/useSemanticElements: two buttons, not the fields of a form */}
			<div
				aria-labelledby={`${id}-label`}
				className="grid grid-cols-2 gap-2"
				role="group"
			>
				<Button
					aria-pressed={choice === "accept"}
					disabled={blocked !== null || pending}
					onClick={() => pick("accept")}
					size="lg"
					variant={choice === "decline" ? "outline" : "default"}
				>
					<CheckIcon aria-hidden />
					Accept
				</Button>
				<Button
					aria-pressed={choice === "decline"}
					disabled={pending}
					onClick={() => pick("decline")}
					size="lg"
					variant={choice === "decline" ? "destructive" : "outline"}
				>
					<XIcon aria-hidden />
					Decline
				</Button>
			</div>
			{choice ? (
				<>
					<p className="text-sm">{text[choice]}</p>
					<Field>
						<FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
						<Textarea
							id={`${id}-reason`}
							maxLength={MAX}
							minLength={MIN}
							onChange={(event) => setReason(event.target.value)}
							placeholder="What you checked and why"
							ref={field}
							required
							value={reason}
						/>
						<FieldDescription>
							At least {MIN} characters. {text.hint}
						</FieldDescription>
					</Field>
					<Button
						busy={pending}
						disabled={trimmed.length < MIN}
						size="lg"
						type="submit"
					>
						{pending ? text.busy : text.submit}
					</Button>
				</>
			) : null}
		</form>
	);
}
