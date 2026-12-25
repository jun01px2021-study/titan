/**
 * Wire types of the Item Designer: the `designer` part of a submission, the
 * sound upload and what the submission page gets back
 * (`WorkshopDetail.design`). Types only.
 */
import type { DesignerKindId } from "./workshop-designer-kinds";

/** `designer` part of `POST /api/workshop/submissions`. */
export interface DesignInput {
	/** The one colour of a Name Tag, a Chat Dye, a text kind, a title or a paint. */
	color?: string;
	dyeBlu?: string;
	dyeRed?: string;
	/** Title, Paint Can: a gradient spec ("sweep 7 RRGGBB RRGGBB") instead of `color`. */
	gradient?: string;
	kind: DesignerKindId;
	/**
	 * Death Ragdoll: the look (a key of DEATH_RAGDOLL_LOOKS). Nameplate, avatar
	 * frame, name style: the id its item will have, the "-made" one
	 * (./flair-piece).
	 */
	look?: string;
	/** Trail, Emote, Badge: the id of the player's own uploaded picture. */
	picture?: string;
	tagAfterName?: boolean;
	/**
	 * Name Tag: the text with `#rrggbb` codes, without the `*`. Text kinds
	 * (Hud Title, Join Message…): their one line of plain text. Titles: their
	 * words, without "Title: ".
	 */
	tagText?: string;
	/** Sound kinds: the id `POST /uploads/audio` returned. */
	uploadId?: string;
}

/** `POST /api/workshop/uploads/audio` → 201 (200 when the same file was already uploaded). */
export interface WorkshopUploadResult {
	bytes: number;
	durationMs: number;
	id: string;
	kind: DesignerKindId;
	sampleRate: number;
	sha256: string;
}

/** The sound of a submission as the viewer may use it. */
export interface DesignAudioView {
	bytes: number;
	/** Staff and the author may save the file. */
	canDownload: boolean;
	/** False for signed-out visitors and, on a closed submission, for other players. */
	canListen: boolean;
	/** Staff may remove the sound (the submission stays). */
	canRemove: boolean;
	durationMs: number;
	id: string;
	/** Staff removed the sound. */
	removed: boolean;
	sampleRate: number;
}

/** `WorkshopDetail.design`: what was made in the Item Designer. */
export interface WorkshopDesignView {
	audio: DesignAudioView | null;
	color: string;
	dyeBlu: string;
	dyeRed: string;
	/** A Title's or a Paint Can's gradient spec, "" for one colour. */
	gradient: string;
	kind: DesignerKindId;
	/** The look, as in DesignInput; "" for the other kinds. */
	look: string;
	/** Trail, Emote, Badge: the address of its picture; "" for the other kinds. */
	picture: string;
	/** File name of the sound or of the sprite in the game; "" without one. */
	soundName: string;
	tagAfterName: boolean;
	/** A Name Tag's text (with colour codes), a text kind's line, a title's words. */
	tagText: string;
}

/** `DELETE /api/workshop/uploads/:id` (staff). */
export interface RemoveUploadResult {
	removed: true;
}
