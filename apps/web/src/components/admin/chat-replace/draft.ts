// What the rule form holds while staff type (titantf/titan#177), and how it
// becomes the body the API takes.
import {
	type ChatReplaceInput,
	type ChatReplaceRule,
	chatReplaceInputSchema,
	replaceChat,
} from "@hype/contracts/chat-replace";

export type ChatReplaceText = "pattern" | "replacement";

/** The form of a new rule, or of `rule` when staff change one. */
export const ruleDraftOf = (rule?: ChatReplaceRule): ChatReplaceInput => ({
	enabled: rule?.enabled ?? true,
	mode: rule?.mode ?? "word",
	pattern: rule?.pattern ?? "",
	replacement: rule?.replacement ?? "",
});

/** What is wrong with each text, or null: the API's own check. */
export function ruleDraftErrors(
	draft: ChatReplaceInput
): Record<ChatReplaceText, string | null> {
	const { shape } = chatReplaceInputSchema;
	const mistake = (field: ChatReplaceText) =>
		shape[field].safeParse(draft[field]).error?.issues[0]?.message ?? null;
	return { pattern: mistake("pattern"), replacement: mistake("replacement") };
}

/** The body to send. */
export const ruleInputOf = (draft: ChatReplaceInput): ChatReplaceInput => ({
	enabled: draft.enabled,
	mode: draft.mode,
	pattern: draft.pattern.trim(),
	replacement: draft.replacement.trim(),
});

/** `sample` as others read it with this rule alone, or null while the rule has a mistake. */
export function rulePreview(
	draft: ChatReplaceInput,
	sample: string
): string | null {
	const errors = ruleDraftErrors(draft);
	return errors.pattern || errors.replacement
		? null
		: replaceChat(sample, [ruleInputOf(draft)]).message;
}
