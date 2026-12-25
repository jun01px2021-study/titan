// The Item Designer on the server: turn the `designer` part of a submission
// into the item fields an accept makes the store item from, keep the design of a
// submission (`WorkshopDesign`) and attach its sound. The detail page's view
// of a design is in ./design-view.
//
// A design is written once, when the submission is created. Later edits
// (`PATCH /submissions/:id`) change the title, description, tags and the
// item's quality, never the designed part: `planEditedDesign` puts the stored
// values back over whatever the form sent.
import {
	DEATH_RAGDOLL_NAME_PREFIX,
	isDeathRagdollLook,
} from "@hype/contracts/death-ragdolls";
import {
	PAINT_CAN_NAME_PREFIX,
	parsePaintSpec,
} from "@hype/contracts/item-paint";
import { normalizeItemText } from "@hype/contracts/item-text-rules";
import {
	type DesignerKind,
	designerKind,
	designerKindForItemType,
	designFunction,
	isLookKind,
	isPaintKind,
	isPictureKind,
	isRagdollKind,
	isSoundKind,
	isTitleKind,
	needsDesign,
	soundFunctionName,
} from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";
import {
	decodeTagText,
	encodeTagText,
	hex6,
	parseTagItemName,
	TAG_PROBLEM_TEXT,
	tagItemName,
	tagProblem,
} from "@hype/contracts/workshop-tags";
import {
	textKindColor,
	textProblem,
	textProblemText,
} from "@hype/contracts/workshop-text";
import {
	titleItemName,
	titleLook,
	titleProblem,
	titleProblemText,
} from "@hype/contracts/workshop-titles";
import { WorkshopDesignModel, WorkshopSubmissionModel } from "@hype/db";

import {
	type Actor,
	type ClientSession,
	type ObjectId,
	WorkshopError,
} from "./common";
import { designedPicture, designPictureUrl } from "./design-picture";
import { designedLook } from "./design-piece";
import {
	blankDesign as blank,
	type DesignDoc,
	type DesignFields,
	type DesignPlan,
	type DesignRecord,
	type DesignSource,
	recordOf,
	valuesOf,
} from "./design-record";
import { assertItemType } from "./item-type-rules";
import { attachUpload, findAttachableUpload, type UploadDoc } from "./uploads";

const invalid = (code: string, message: string) =>
	new WorkshopError(422, code, message);

const textInvalid = (problem: string, message: string) =>
	invalid(`TEXT_${problem.toUpperCase().replaceAll("-", "_")}`, message);

const tooDark = () =>
	invalid(
		"DESIGN_COLOR_TOO_DARK",
		"Pick a brighter colour: this one is too dark to read in game chat"
	);

const requireColor = (raw: string | undefined, what: string): string => {
	const color = hex6(raw);
	if (!color) {
		throw invalid("DESIGN_COLOR_REQUIRED", `Pick ${what}`);
	}
	return color;
};

function designedTag(input: DesignInput): DesignRecord {
	const color = requireColor(input.color, "the tag's colour");
	// Re-encode: lower-case codes, no code that changes nothing.
	const text = encodeTagText(decodeTagText(input.tagText ?? "", color), color);
	const problem = tagProblem(text);
	if (problem) {
		throw invalid("TAG_INVALID", TAG_PROBLEM_TEXT[problem]);
	}
	return {
		...blank("name-tag"),
		color,
		tagAfterName: Boolean(input.tagAfterName),
		tagText: text,
	};
}

/**
 * A text kind (Hud Title, Join Message…): one colour that reads on the
 * game's chat box (any but the ones too dark) and one line that passes the
 * game's rules for the type (`textProblem`: length, plain text, the word
 * filter, `{name}` in a message). A kind the game always writes in white
 * keeps that colour, whatever was sent.
 */
function designedText(kind: DesignerKind, input: DesignInput): DesignRecord {
	const picked = requireColor(kind.fixedColor ?? input.color, "the colour");
	const color = textKindColor(picked);
	if (!color) {
		throw tooDark();
	}
	const text = normalizeItemText(input.tagText ?? "");
	const problem = textProblem(kind, text);
	if (problem) {
		throw textInvalid(problem, textProblemText(kind, problem, text));
	}
	return { ...blank(kind.id), color, tagText: text };
}

/** A Title or Building Title: its words, and one colour or a gradient. */
function designedTitle(kind: DesignerKind, input: DesignInput): DesignRecord {
	const words = normalizeItemText(input.tagText ?? "");
	const problem = titleProblem(kind, words);
	if (problem) {
		throw textInvalid(problem, titleProblemText(kind, problem));
	}
	const look = titleLook(kind, input);
	if (look.problem === "dark") {
		throw tooDark();
	}
	if (look.problem === "missing") {
		throw invalid("DESIGN_COLOR_REQUIRED", "Pick the title's colour");
	}
	return {
		...blank(kind.id),
		color: look.color,
		gradient: look.gradient,
		tagText: words,
	};
}

/** A Paint Can: one colour or a gradient, as the Custom Paint Can takes it. */
function designedPaint(kind: DesignerKind, input: DesignInput): DesignRecord {
	const gradient = parsePaintSpec(input.gradient);
	return gradient
		? { ...blank(kind.id), gradient }
		: {
				...blank(kind.id),
				color: requireColor(input.color, "the paint's colour"),
			};
}

/** A Death Ragdoll: one of the looks the game knows. */
function designedRagdoll(kind: DesignerKind, input: DesignInput): DesignRecord {
	if (!isDeathRagdollLook(input.look)) {
		throw invalid("DESIGN_LOOK_REQUIRED", "Pick how the body looks");
	}
	return { ...blank(kind.id), look: input.look };
}

/** The design of a kind without a sound, a look or a picture, from the designer's input. */
function designedRecord(kind: DesignerKind, input: DesignInput): DesignRecord {
	switch (kind.needs) {
		case "tag":
			return designedTag(input);
		case "text":
			return designedText(kind, input);
		case "title":
			return designedTitle(kind, input);
		case "paint":
			return designedPaint(kind, input);
		case "ragdoll":
			return designedRagdoll(kind, input);
		case "team-colors":
			return {
				...blank(kind.id),
				dyeBlu: requireColor(input.dyeBlu, "the BLU colour"),
				dyeRed: requireColor(input.dyeRed, "the RED colour"),
			};
		default:
			return {
				...blank(kind.id),
				color: requireColor(input.color, "the chat colour"),
			};
	}
}

/**
 * An item sent in without a design (the normal form, an old client): its type
 * must be open, with its picture and file (./item-type-rules). A type of the
 * Item Designer is refused: without its design it has no text, colour or
 * sound, so it could never be accepted.
 */
function requireUndesigned(source: DesignSource): void {
	if (source.type !== "Item") {
		return;
	}
	assertItemType(source);
	const kind = designerKindForItemType(source.itemType);
	if (kind) {
		throw invalid(
			"DESIGN_REQUIRED",
			`Make a ${kind.label} in the Item Designer`
		);
	}
}

/** The kinds whose item is named by the design itself. */
const namesItself = (kind: DesignerKind): boolean =>
	kind.needs === "tag" || isTitleKind(kind);

/** `name` with the type's prefix ("Paint Can: ") in front, once. */
const prefixed = (prefix: string, name: string): string =>
	name.toLowerCase().startsWith(prefix.trim().toLowerCase())
		? name
		: `${prefix}${name}`;

function designedName(
	kind: DesignerKind,
	record: DesignRecord,
	itemName: string
): string {
	if (kind.needs === "tag") {
		return tagItemName(record.tagText, record.tagAfterName);
	}
	if (isTitleKind(kind)) {
		return titleItemName(kind, record.tagText);
	}
	if (isPaintKind(kind)) {
		return prefixed(PAINT_CAN_NAME_PREFIX, itemName);
	}
	return isRagdollKind(kind)
		? prefixed(DEATH_RAGDOLL_NAME_PREFIX, itemName)
		: itemName;
}

function fieldsFor(
	kind: DesignerKind,
	record: DesignRecord,
	itemName: string
): DesignFields {
	// The picture of a Trail, an Emote or a Badge is the item's own.
	const itemImage = designPictureUrl(record.picture);
	return {
		itemFunction: designFunction(kind, valuesOf(record)),
		itemName: designedName(kind, record, itemName),
		itemType: kind.itemType,
		...(itemImage ? { itemImage } : {}),
	};
}

/**
 * Colour items sent with the old colour fields (`nametagColor`,
 * `namedyeRed`…, no `designer`): the same design, read from those fields.
 * Null when the request carries no colour for its item type.
 */
function legacyRecord(source: DesignSource): DesignRecord | null {
	const kind = designerKindForItemType(source.itemType);
	if (
		source.type !== "Item" ||
		!kind ||
		isSoundKind(kind) ||
		needsDesign(kind)
	) {
		return null;
	}
	if (kind.needs === "tag") {
		const color = hex6(source.nametagColor);
		if (!color) {
			return null;
		}
		const tag = parseTagItemName(source.itemName);
		return {
			...blank(kind.id),
			color,
			tagAfterName: tag.afterName,
			tagText: tag.text,
		};
	}
	if (kind.needs === "team-colors") {
		const dyeRed = hex6(source.namedyeRed);
		const dyeBlu = hex6(source.namedyeBlu);
		return dyeRed && dyeBlu ? { ...blank(kind.id), dyeBlu, dyeRed } : null;
	}
	const color = hex6(source.chatdyeColor);
	return color ? { ...blank(kind.id), color } : null;
}

/** The design of a kind without a sound, whatever it is made from. */
async function silentRecord(
	actor: Actor,
	kind: DesignerKind,
	input: DesignInput,
	itemName: string
): Promise<DesignRecord> {
	if (isLookKind(kind)) {
		return await designedLook(actor, kind, input);
	}
	return isPictureKind(kind)
		? await designedPicture(actor, kind, input, itemName)
		: designedRecord(kind, input);
}

/**
 * Plan the design of a new submission. Throws 422 when the designed item
 * is not complete (a tag without text, a dye without a colour, a sound
 * that is not the player's own unattached upload, a look that cannot be read, a
 * picture that is not theirs).
 */
export async function planNewDesign(
	actor: Actor,
	source: DesignSource
): Promise<DesignPlan | null> {
	const input = source.designer;
	if (!input) {
		const record = legacyRecord(source);
		if (record) {
			return { fields: {}, keepItemFunction: false, record, uploadId: null };
		}
		requireUndesigned(source);
		return null;
	}
	if (source.type !== "Item") {
		throw invalid(
			"DESIGN_NEEDS_ITEM",
			"A designed item is submitted as an Item"
		);
	}
	const kind = designerKind(input.kind);
	const itemName = source.itemName.trim();
	if (!(namesItself(kind) || itemName)) {
		throw invalid("MISSING_FIELDS", "Give the item a name");
	}
	if (kind.needs !== "sound") {
		const record = await silentRecord(actor, kind, input, itemName);
		return {
			fields: fieldsFor(kind, record, itemName),
			keepItemFunction: false,
			record,
			uploadId: null,
		};
	}
	if (!input.uploadId) {
		throw invalid("UPLOAD_REQUIRED", `A ${kind.label} needs its sound`);
	}
	const upload = await findAttachableUpload(actor, input.uploadId, kind.id);
	const uploadId = String(upload._id);
	const record: DesignRecord = {
		...blank(kind.id),
		durationMs: upload.durationMs,
		soundName: soundFunctionName(itemName, uploadId),
	};
	return {
		fields: fieldsFor(kind, record, itemName),
		keepItemFunction: false,
		record,
		uploadId,
	};
}

/**
 * Plan an edit. A submission with a design keeps it: its item type, name
 * tag text, colours, sound and `function` come from the stored design,
 * whatever the form sent. Without a design, the old colour fields still
 * work; a form that sends none of them leaves the stored `function` alone.
 * An item cannot be turned into a type here that it could not be sent in as,
 * but one that was stored as such before that rule stays editable.
 */
export async function planEditedDesign(
	workshopId: ObjectId,
	source: DesignSource
): Promise<DesignPlan | null> {
	const doc = await WorkshopDesignModel.findOne({
		workshopId,
	}).lean<DesignDoc>();
	const legacy = legacyRecord(source);
	if (doc) {
		if (source.type !== "Item") {
			throw invalid(
				"DESIGN_LOCKED",
				"This was made in the Item Designer and stays an item"
			);
		}
		const stored = recordOf(doc);
		const kind = designerKind(stored.kind);
		// Old clients still change a colour design through the colour fields.
		const record = legacy && legacy.kind === stored.kind ? legacy : null;
		return {
			fields: fieldsFor(
				kind,
				record ?? stored,
				source.itemName.trim() || kind.label
			),
			keepItemFunction: false,
			record,
			uploadId: null,
		};
	}
	const before = await WorkshopSubmissionModel.findById(workshopId, {
		itemType: 1,
		type: 1,
	}).lean();
	const sameType =
		before?.type === source.type && (before.itemType ?? "") === source.itemType;
	if (!(sameType || legacy)) {
		requireUndesigned(source);
	}
	if (legacy) {
		return {
			fields: {},
			keepItemFunction: false,
			record: legacy,
			uploadId: null,
		};
	}
	const kind = designerKindForItemType(source.itemType);
	return source.type === "Item" && kind
		? { fields: {}, keepItemFunction: true, record: null, uploadId: null }
		: null;
}

/** The submission's item fields with the plan applied. */
export function withDesign<T extends DesignFields>(
	base: T,
	plan: DesignPlan | null
): T | Omit<T, "itemFunction"> {
	if (!plan) {
		return base;
	}
	const merged = { ...base, ...plan.fields };
	if (plan.keepItemFunction) {
		const { itemFunction: _kept, ...rest } = merged;
		return rest;
	}
	return merged;
}

/** Write the design and attach its sound, inside the submission's transaction. */
export async function saveDesign(
	session: ClientSession,
	actor: Actor,
	workshopId: ObjectId,
	plan: DesignPlan | null
): Promise<void> {
	if (!plan?.record) {
		return;
	}
	let upload: UploadDoc | null = null;
	if (plan.uploadId) {
		upload = await attachUpload(session, {
			actor,
			kind: plan.record.kind,
			submissionId: workshopId,
			uploadId: plan.uploadId,
		});
	}
	// Upsert: an edit through the old colour fields replaces the colours of
	// the one design a submission has (unique on `workshopId`).
	await WorkshopDesignModel.updateOne(
		{ workshopId },
		{ $set: { ...plan.record, uploadId: upload?._id ?? null } },
		{ session, upsert: true }
	);
}
