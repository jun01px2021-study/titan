// Reads what a compiled SourceMod plugin says about itself (titantf/titan#1749):
// name, version, author, the phrase files, libraries and extensions it wants.
// It only reads tables of the file; nothing of it ever runs here.
//
// Format (SourcePawn "smx v1"): a 24-byte header, a table of sections, a string
// table with their names, then the sections, zlib-packed from `dataoffs` on.
import { inflateSync } from "node:zlib";

const MAGIC = 0x53_50_46_46;
const HEADER_BYTES = 24;
const SECTION_BYTES = 12;
const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
const MAX_TABLE_ROWS = 20_000;
const CELL = 4;
const TEXT_MAX = 400;
const PHRASES_RE = /[A-Za-z0-9_][\w.+-]{0,80}\.phrases(?![\w-])/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it drops
const CONTROL_RE = /[\u0000-\u001f\u007f]+/g;
const GAMEDATA_NATIVES = new Set([
	"GameData.GameData",
	"LoadGameConfigFile",
	"PrepSDKCall_SetFromConf",
]);

export interface SmxInfo {
	author: string;
	description: string;
	/** Required extensions, by file name (`dhooks.ext`). */
	extensions: string[];
	/** Required plugin libraries, with the plugin file that usually has each. */
	libraries: { file: string; name: string }[];
	name: string;
	/** Phrase files it may load, without `.txt` (`rocket.phrases`). */
	phrases: string[];
	usesGamedata: boolean;
	version: string;
}

/** The file is not a plugin this server can read; the message is for staff. */
export class SmxError extends Error {}

const broken = () => new SmxError("This is not a working .smx file");

interface Section {
	offset: number;
	size: number;
}

/** Unpacks at most `most` bytes; null when the data is broken or longer. */
function unpacked(data: Buffer, most: number): Buffer | null {
	try {
		return inflateSync(data, { maxOutputLength: Math.max(1, most) });
	} catch {
		return null;
	}
}

function unpack(bytes: Uint8Array): Buffer {
	const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (file.length < HEADER_BYTES || file.readUInt32LE(0) !== MAGIC) {
		throw broken();
	}
	const compression = file.readUInt8(6);
	const diskSize = file.readUInt32LE(7);
	const imageSize = file.readUInt32LE(11);
	const dataAt = file.readUInt32LE(20);
	if (
		diskSize > file.length ||
		imageSize > MAX_IMAGE_BYTES ||
		imageSize < HEADER_BYTES ||
		dataAt < HEADER_BYTES ||
		dataAt > diskSize
	) {
		throw broken();
	}
	if (compression === 0) {
		return file.subarray(0, Math.min(imageSize, file.length));
	}
	if (compression !== 1) {
		throw new SmxError("This .smx is packed in a way nobody here can read");
	}
	const rest = unpacked(file.subarray(dataAt, diskSize), imageSize - dataAt);
	if (!rest) {
		throw broken();
	}
	return Buffer.concat([file.subarray(0, dataAt), rest]);
}

function textAt(image: Buffer, at: number, end = image.length): string {
	if (at < 0 || at >= end) {
		return "";
	}
	const stop = image.indexOf(0, at);
	const until = Math.min(stop < 0 ? end : stop, end, at + TEXT_MAX);
	return image.toString("utf8", at, until).replace(CONTROL_RE, " ").trim();
}

function sectionsOf(image: Buffer): Map<string, Section> {
	const count = image.readUInt8(15);
	const names = image.readUInt32LE(16);
	const out = new Map<string, Section>();
	for (let i = 0; i < count; i += 1) {
		const row = HEADER_BYTES + i * SECTION_BYTES;
		const offset = image.readUInt32LE(row + 4);
		const size = image.readUInt32LE(row + 8);
		if (offset + size > image.length) {
			throw broken();
		}
		out.set(textAt(image, names + image.readUInt32LE(row)), { offset, size });
	}
	return out;
}

/** The parts of a plugin image the reads below use. */
class Image {
	private readonly image: Buffer;
	private readonly sections: Map<string, Section>;
	private readonly memory: Section;

	constructor(image: Buffer) {
		this.image = image;
		this.sections = sectionsOf(image);
		const data = this.sections.get(".data");
		if (!(data && this.sections.has(".code")) || data.size < 3 * CELL) {
			throw broken();
		}
		const size = image.readUInt32LE(data.offset);
		const offset = data.offset + image.readUInt32LE(data.offset + 2 * CELL);
		if (offset + size > data.offset + data.size) {
			throw broken();
		}
		this.memory = { offset, size };
	}

	private nameAt(at: number): string {
		const names = this.sections.get(".names");
		return names
			? textAt(this.image, names.offset + at, names.offset + names.size)
			: "";
	}

	/** Every name of a table whose rows end with the name offset. */
	private table(
		section: string,
		cells: number
	): { at: number; name: string }[] {
		const found = this.sections.get(section);
		if (!found) {
			return [];
		}
		const rows = Math.min(
			Math.floor(found.size / (cells * CELL)),
			MAX_TABLE_ROWS
		);
		return Array.from({ length: rows }, (_, i) => {
			const row = found.offset + i * cells * CELL;
			return {
				at: this.image.readUInt32LE(row),
				name: this.nameAt(this.image.readUInt32LE(row + (cells - 1) * CELL)),
			};
		});
	}

	publics() {
		return this.table(".pubvars", 2);
	}

	natives(): string[] {
		return this.table(".natives", 1).map(({ name }) => name);
	}

	cell(at: number): number {
		return at >= 0 && at + CELL <= this.memory.size
			? this.image.readUInt32LE(this.memory.offset + at)
			: 0;
	}

	/** The string a cell of a struct points at. */
	pointer(at: number): string {
		const { offset, size } = this.memory;
		return textAt(this.image, offset + this.cell(at), offset + size);
	}

	memoryText(): string {
		const { offset, size } = this.memory;
		return this.image.toString("latin1", offset, offset + size);
	}
}

/** Reads a `.smx`; throws {@link SmxError} when it is not a readable plugin. */
export function readSmx(bytes: Uint8Array): SmxInfo {
	try {
		return infoOf(new Image(unpack(bytes)));
	} catch (error) {
		// A read outside the file: the tables point at nothing.
		throw error instanceof SmxError ? error : broken();
	}
}

function infoOf(image: Image): SmxInfo {
	const info: SmxInfo = {
		author: "",
		description: "",
		extensions: [],
		libraries: [],
		name: "",
		phrases: [
			...new Set(
				[...image.memoryText().matchAll(PHRASES_RE)].map(([match]) =>
					match.toLowerCase()
				)
			),
		],
		usesGamedata: image.natives().some((name) => GAMEDATA_NATIVES.has(name)),
		version: "",
	};
	for (const { at, name } of image.publics()) {
		if (name === "myinfo") {
			info.name = image.pointer(at);
			info.description = image.pointer(at + CELL);
			info.author = image.pointer(at + 2 * CELL);
			info.version = image.pointer(at + 3 * CELL);
		} else if (name.startsWith("__ext_") && image.cell(at + 3 * CELL) !== 0) {
			info.extensions.push(image.pointer(at + CELL).toLowerCase());
		} else if (name.startsWith("__pl_") && image.cell(at + 2 * CELL) !== 0) {
			info.libraries.push({
				file: image.pointer(at + CELL),
				name: image.pointer(at),
			});
		}
	}
	info.extensions = info.extensions.filter(Boolean);
	info.libraries = info.libraries.filter(({ name }) => name);
	return info;
}
