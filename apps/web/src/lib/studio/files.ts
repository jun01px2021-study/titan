// Which files the Workshop studio opens, told from their first bytes (a name
// or a type can be wrong), and what to say about the others. Nothing here
// uploads anything: the file stays in the tab.
import { pictureKind } from "@/lib/picture-fit";

export type SourceKind = "moving" | "still" | "video";

/** How much of a file is read to know it. */
export const HEAD_BYTES = 32;

const MB = 1024 * 1024;
/** Pictures are read into memory whole. */
export const PICTURE_MAX_BYTES = 50 * MB;
/** A video is played from the disk, so it may be large. */
export const VIDEO_MAX_BYTES = 1024 * MB;

export const PICTURE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
export const VIDEO_ACCEPT = "video/*,.mp4,.m4v,.mov,.webm";

const PICTURE_WORDS = "a PNG, JPG, WebP or GIF picture";
const VIDEO_WORDS = "an MP4, WebM or MOV video";

const ascii = (bytes: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...bytes.subarray(from, to));

/** Photo formats in the same container as an MP4 (iPhone photos, AVIF). */
const PHOTO_BRANDS = new Set([
	"avif",
	"avis",
	"heic",
	"heix",
	"hevc",
	"mif1",
	"msf1",
]);
const EBML = [0x1a, 0x45, 0xdf, 0xa3];
/** QuickTime files older than its `ftyp` start with one of these. */
const OLD_MOV = new Set(["mdat", "moov", "wide"]);

/** What the first bytes say the file is, or null for anything else. */
export function kindOfBytes(head: Uint8Array): SourceKind | null {
	const picture = pictureKind(head);
	if (picture.type) {
		return picture.animated ? "moving" : "still";
	}
	const box = ascii(head, 4, 8);
	if (box === "ftyp") {
		return PHOTO_BRANDS.has(ascii(head, 8, 12)) ? "still" : "video";
	}
	if (OLD_MOV.has(box) || EBML.every((byte, i) => head[i] === byte)) {
		return "video";
	}
	return null;
}

/** Whether the studio opens this file: what it is, or why not, in words. */
export function checkSource(
	file: { size: number },
	head: Uint8Array,
	takesVideo: boolean
): { kind: SourceKind } | { problem: string } {
	if (file.size === 0) {
		return { problem: "That file is empty." };
	}
	const kind = kindOfBytes(head);
	if (!kind) {
		return {
			problem: `The studio cannot open that file. Use ${PICTURE_WORDS}${takesVideo ? `, or ${VIDEO_WORDS}` : ""}.`,
		};
	}
	if (kind === "video" && !takesVideo) {
		return { problem: `A video does not work here. Use ${PICTURE_WORDS}.` };
	}
	const most = kind === "video" ? VIDEO_MAX_BYTES : PICTURE_MAX_BYTES;
	if (file.size > most) {
		return {
			problem: `That file is larger than ${most / MB} MB. Use a smaller one.`,
		};
	}
	return { kind };
}

const ENDING_RE = /\.[^.]*$/;
const NOT_NAME_RE = /[^a-z0-9]+/g;
const EDGE_DASHES_RE = /^-+|-+$/g;

/** The new file is named after the one it came from. */
export function outputName(source: string, ending: string): string {
	const base = source
		.replace(ENDING_RE, "")
		.toLowerCase()
		.replace(NOT_NAME_RE, "-")
		.replace(EDGE_DASHES_RE, "")
		.slice(0, 60);
	return `${base || "studio"}.${ending}`;
}
