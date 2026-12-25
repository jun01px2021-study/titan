// Shapes of the Item Designer on the server: what a submission request
// carries, what a design decides, and the stored `WorkshopDesign`.
import type {
	DesignerKindId,
	DesignValues,
} from "@hype/contracts/workshop-designer";
import type { DesignInput } from "@hype/contracts/workshop-designs";
import type { WorkshopDesign } from "@hype/db";

import type { ObjectId } from "./common";

/** The parts of a submission request the designer reads. */
export interface DesignSource {
	chatdyeColor?: string;
	designer?: DesignInput;
	file: string;
	itemImage: string;
	itemName: string;
	itemType: string;
	namedyeBlu?: string;
	namedyeRed?: string;
	nametagColor?: string;
	type: string;
}

/** Submission fields a design decides. */
export interface DesignFields {
	itemFunction?: string;
	/** Only of a kind whose picture is the design. */
	itemImage?: string;
	itemName?: string;
	itemType?: string;
}

export interface DesignRecord {
	color: string;
	durationMs: number;
	dyeBlu: string;
	dyeRed: string;
	/** A Title's or a Paint Can's gradient spec, or empty for one colour. */
	gradient: string;
	kind: DesignerKindId;
	/** A Death Ragdoll's look, or the id of a designed one ("plate-made:1..."), else empty. */
	look: string;
	/** The id of a Trail's, an Emote's or a Badge's picture, else empty. */
	picture: string;
	soundName: string;
	tagAfterName: boolean;
	/** A Name Tag's text, the one line of a text kind or a title's words. */
	tagText: string;
}

export interface DesignPlan {
	/** Overrides for the submission's item fields. */
	fields: DesignFields;
	/** Edit only: leave the stored `itemFunction` as it is. */
	keepItemFunction: boolean;
	/** The `WorkshopDesign` to write, or null when the stored one stays. */
	record: DesignRecord | null;
	/** The sound to attach in the submission's transaction. */
	uploadId: string | null;
}

export const blankDesign = (kind: DesignerKindId): DesignRecord => ({
	color: "",
	durationMs: 0,
	dyeBlu: "",
	dyeRed: "",
	gradient: "",
	kind,
	look: "",
	picture: "",
	soundName: "",
	tagAfterName: false,
	tagText: "",
});

/** The values `designFunction` reads. */
export const valuesOf = (record: DesignRecord): DesignValues => ({
	color: record.color,
	durationMs: record.durationMs,
	dyeBlu: record.dyeBlu,
	dyeRed: record.dyeRed,
	gradient: record.gradient,
	look: record.look,
	soundName: record.soundName,
	text: record.tagText,
});

export type DesignDoc = WorkshopDesign & { _id: ObjectId };

export const recordOf = (doc: DesignDoc): DesignRecord => ({
	color: doc.color ?? "",
	durationMs: doc.durationMs ?? 0,
	dyeBlu: doc.dyeBlu ?? "",
	dyeRed: doc.dyeRed ?? "",
	gradient: doc.gradient ?? "",
	kind: doc.kind as DesignerKindId,
	look: doc.look ?? "",
	picture: doc.picture ?? "",
	soundName: doc.soundName ?? "",
	tagAfterName: Boolean(doc.tagAfterName),
	tagText: doc.tagText ?? "",
});
