"use client";

import {
	CHAT_REPLACE_LIMITS,
	CHAT_REPLACE_MODE_TEXT,
	CHAT_REPLACE_MODES,
	type ChatReplaceInput,
	type ChatReplaceRule,
} from "@hype/contracts/chat-replace";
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

import { SimpleSelect } from "../simple-select";
import {
	type ChatReplaceText,
	ruleDraftErrors,
	ruleDraftOf,
	ruleInputOf,
	rulePreview,
} from "./draft";

const HINTS: Record<ChatReplaceText, string> = {
	pattern: "Capital letters make no difference.",
	replacement: "To hide a word, use ***.",
};

const MODES = CHAT_REPLACE_MODES.map((value) => ({
	label: CHAT_REPLACE_MODE_TEXT[value].label,
	value,
}));

/**
 * Add a chat replacement, or change `rule` (/admin/chat-replace,
 * titantf/titan#177). A dialog on a computer, a drawer on a phone. Mount it
 * when it opens: the fields start from `rule` once.
 */
export function ChatReplaceForm({
	busy,
	onClose,
	onSave,
	rule,
}: {
	busy: boolean;
	onClose: () => void;
	onSave: (input: ChatReplaceInput) => void;
	rule?: ChatReplaceRule;
}) {
	const id = useId();
	const ids = {
		enabled: `${id}-enabled`,
		mode: `${id}-mode`,
		pattern: `${id}-pattern`,
		replacement: `${id}-replacement`,
		sample: `${id}-sample`,
	};
	const [draft, setDraft] = useState(() => ruleDraftOf(rule));
	const [sample, setSample] = useState("");
	const form = useFormErrors();
	const checks = () => {
		const errors = ruleDraftErrors(draft);
		return {
			[ids.pattern]: errors.pattern,
			[ids.replacement]: errors.replacement,
		};
	};
	const field = (name: ChatReplaceText, label: string) => (
		<Field>
			<FieldLabel htmlFor={ids[name]}>{label}</FieldLabel>
			<Input
				autoComplete="off"
				id={ids[name]}
				maxLength={CHAT_REPLACE_LIMITS[name]}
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
	const preview = sample.trim() ? rulePreview(draft, sample) : null;
	return (
		<Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
			<DialogContent>
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(() => onSave(ruleInputOf(draft)), checks)}
				>
					<DialogHeader>
						<DialogTitle>{rule ? "Edit rule" : "Add a rule"}</DialogTitle>
						<DialogDescription>
							It counts for every chat message, old ones too. Staff still find
							what the player typed in the logs.
						</DialogDescription>
					</DialogHeader>
					{field("pattern", "Text")}
					<Field>
						<FieldLabel htmlFor={ids.mode}>Where</FieldLabel>
						<SimpleSelect
							className="w-full"
							id={ids.mode}
							onChange={(mode) => setDraft((d) => ({ ...d, mode }))}
							options={MODES}
							value={draft.mode}
						/>
						<FieldDescription>
							{CHAT_REPLACE_MODE_TEXT[draft.mode].hint}
						</FieldDescription>
					</Field>
					{field("replacement", "Others read")}
					<Field>
						<FieldLabel htmlFor={ids.sample}>Try a message</FieldLabel>
						<Input
							autoComplete="off"
							id={ids.sample}
							onChange={(e) => setSample(e.target.value)}
							value={sample}
						/>
						<FieldDescription
							aria-live="polite"
							className="break-words"
							role="status"
						>
							{preview === null
								? "Type a message to see how others read it."
								: `Others read: ${preview}`}
						</FieldDescription>
					</Field>
					<div className="flex min-h-10 items-center gap-3">
						<Switch
							checked={draft.enabled}
							id={ids.enabled}
							onCheckedChange={(enabled) =>
								setDraft((d) => ({ ...d, enabled }))
							}
						/>
						<Label htmlFor={ids.enabled}>Use this rule</Label>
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
