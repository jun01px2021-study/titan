// The model's answer for "Write it for me" (#1176), checked: one strict shape
// per kind of design, then the rules typed text goes through (word filter,
// lengths, colours that can be read in the game). It knows nothing of the
// player's idea and cannot return a field the asked kind does not have.
import {
	DEATH_RAGDOLL_LOOK_KEYS,
	DEATH_RAGDOLL_LOOKS,
} from "@hype/contracts/death-ragdolls";
import { parsePaintSpec } from "@hype/contracts/item-paint";
import {
	blockedTerm,
	hasControlCharacter,
	normalizeItemText,
	plainTextProblem,
	textLength,
} from "@hype/contracts/item-text-rules";
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import {
	formatTitleGradient,
	TITLE_GRADIENT_MODES,
	type TitleGradientMode,
	titleGradient,
} from "@hype/contracts/title-gradient";
import {
	ASSIST_DESCRIPTION_MAX,
	ASSIST_NAME_MAX,
	type AssistFill,
} from "@hype/contracts/workshop-assist";
import type {
	DesignerKind,
	DesignerNeeds,
} from "@hype/contracts/workshop-designer";
import {
	encodeTagText,
	hex6,
	tagPlainText,
	tagProblem,
} from "@hype/contracts/workshop-tags";
import { textKindColor, textProblem } from "@hype/contracts/workshop-text";
import { titleLook, titleProblem } from "@hype/contracts/workshop-titles";
import { z } from "zod";

import { AssistError } from "./assist-errors";

/* --------------------------------- shapes --------------------------------- */

// Sent to the model as JSON Schema and used to read its answer. No limits
// here: the API's schemas know none, the checks below do.
const color = z.string().describe("6 hex digits without #");
const colors = z.array(color);
const motion = z
	.enum(TITLE_GRADIENT_MODES)
	.describe("sweep moves through the colours, pulse changes all at once");
const described = {
	description: z
		.string()
		.describe("One to three plain sentences for the workshop page"),
};
const named = { ...described, itemName: z.string() };

/** What the design itself is filled with. */
type Fields = Omit<AssistFill, "description" | "itemName">;

/** One kind of design: the answer's shape, and the fields made of it. */
interface Reader {
	read: (kind: DesignerKind, answer: unknown) => Fields;
	schema: z.ZodType;
}

const reader = <Schema extends z.ZodType>(
	schema: Schema,
	read: (kind: DesignerKind, answer: z.output<Schema>) => Fields
): Reader => ({
	read: (kind, answer) => {
		const parsed = schema.safeParse(answer);
		if (!parsed.success) {
			throw new AssistError("ASSIST_UNUSABLE");
		}
		return read(kind, parsed.data);
	},
	schema,
});

/** The value, or "does not fit" when the check gave nothing. */
function need<Value>(value: Value | null | undefined): Value {
	if (value === null || value === undefined) {
		throw new AssistError("ASSIST_UNUSABLE");
	}
	return value;
}

/** One colour or a gradient, as a Title and a Paint Can store it. */
function specOf(
	stops: readonly string[],
	mode: TitleGradientMode
): string | null {
	if (stops.length < 2) {
		return parsePaintSpec(stops[0]);
	}
	const gradient = titleGradient(mode, stops);
	return gradient && formatTitleGradient(gradient);
}

/** A title's colour or gradient; nothing when it cannot be read in the game. */
function titleColour(
	kind: DesignerKind,
	stops: readonly string[],
	mode: TitleGradientMode
): Fields {
	if (!kind.title?.gradient) {
		const one = textKindColor(stops[0]);
		return one ? { color: one } : {};
	}
	const spec = specOf(stops, mode);
	if (!spec) {
		return {};
	}
	const look = titleLook(
		kind,
		stops.length < 2 ? { color: spec } : { gradient: spec }
	);
	return look.problem === null ? { spec } : {};
}

const nameOnly = reader(z.strictObject(named), () => ({}));

const READERS: Record<DesignerNeeds, Reader> = {
	color: reader(z.strictObject({ ...named, color }), (_, answer) => ({
		color: need(hex6(answer.color)),
	})),
	paint: reader(z.strictObject({ ...named, colors, motion }), (_, answer) => ({
		spec: need(specOf(answer.colors, answer.motion)),
	})),
	picture: nameOnly,
	piece: nameOnly,
	ragdoll: reader(
		z.strictObject({
			...named,
			look: z
				.enum(DEATH_RAGDOLL_LOOK_KEYS)
				.describe(
					DEATH_RAGDOLL_LOOK_KEYS.map(
						(key) => `${key}: ${DEATH_RAGDOLL_LOOKS[key]}`
					).join(", ")
				),
		}),
		(_, { look }) => ({ look })
	),
	sound: nameOnly,
	tag: reader(
		z.strictObject({
			...described,
			afterName: z.boolean(),
			parts: z
				.array(z.strictObject({ color, text: z.string() }))
				.describe("The tag from left to right, one part per colour"),
		}),
		(_, { afterName, parts }) => {
			const base = need(hex6(parts[0]?.color));
			const text = encodeTagText(parts, base);
			const typed = parts.map((part) => part.text).join("");
			// A # in the words would be read as a colour code.
			if (
				typed.includes("#") ||
				tagProblem(text) ||
				hasControlCharacter(typed) ||
				blockedTerm(typed)
			) {
				throw new AssistError("ASSIST_UNUSABLE");
			}
			return { afterName, color: base, text };
		}
	),
	"team-colors": reader(
		z.strictObject({ ...named, blu: color, red: color }),
		(_, { blu, red }) => ({
			dyeBlu: need(hex6(blu)),
			dyeRed: need(hex6(red)),
		})
	),
	text: reader(
		z.strictObject({ ...named, color, text: z.string() }),
		(kind, answer) => {
			const text = normalizeItemText(answer.text);
			if (textProblem(kind, text)) {
				throw new AssistError("ASSIST_UNUSABLE");
			}
			// Too dark to read, or a kind the game draws in its own colour: the
			// draft keeps the colour it has.
			const readable = kind.fixedColor ? null : textKindColor(answer.color);
			return { text, ...(readable ? { color: readable } : {}) };
		}
	),
	title: reader(
		z.strictObject({ ...described, colors, motion, text: z.string() }),
		(kind, answer) => {
			const text = normalizeItemText(answer.text);
			if (titleProblem(kind, text)) {
				throw new AssistError("ASSIST_UNUSABLE");
			}
			return { text, ...titleColour(kind, answer.colors, answer.motion) };
		}
	),
};

/** The answer's shape for a kind, as JSON Schema. */
export function answerSchema(kind: DesignerKind): Record<string, unknown> {
	const { $schema: _, ...schema } = z.toJSONSchema(READERS[kind.needs].schema);
	return schema;
}

/* --------------------------------- checks --------------------------------- */

const nameAndDescription = z.object({
	description: z.string(),
	itemName: z.string().optional(),
});

/** Markup or an address: the description is plain sentences or left out. */
const NOT_PLAIN = /[<>[\]{}`\\]|:\/\/|www\.|\w\.(?:com|gg|io|net|org|ru|tf)\b/i;
const SPACES = /\s+/g;

function plainDescription(raw: string): string {
	const text = normalizeItemText(raw.replace(SPACES, " "));
	return textLength(text) > ASSIST_DESCRIPTION_MAX ||
		NOT_PLAIN.test(text) ||
		hasControlCharacter(text)
		? ""
		: text;
}

/** What the draft is filled with, or an AssistError. */
export function checkedFill(kind: DesignerKind, answer: unknown): AssistFill {
	const fields = READERS[kind.needs].read(kind, answer);
	const own = nameAndDescription.parse(answer);
	const words = fields.text ?? "";
	const texts = [
		kind.needs === "tag" ? tagPlainText(words) : words,
		own.itemName ?? "",
		own.description,
	];
	if (texts.some((text) => findBlockedWord(text))) {
		throw new AssistError("ASSIST_REFUSED");
	}
	const itemName = normalizeItemText(own.itemName ?? "");
	const goodName =
		plainTextProblem(itemName, { maxLength: ASSIST_NAME_MAX }) === null;
	const fill: AssistFill = {
		...fields,
		description: plainDescription(own.description),
		...(goodName ? { itemName } : {}),
	};
	if (Object.keys(fields).length === 0 && !(goodName || fill.description)) {
		throw new AssistError("ASSIST_UNUSABLE");
	}
	return fill;
}
