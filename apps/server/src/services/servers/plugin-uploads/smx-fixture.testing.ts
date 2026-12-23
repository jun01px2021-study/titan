// Builds small .smx files for the tests: only the tables readSmx reads.
import { deflateSync } from "node:zlib";

export interface FakePlugin {
	author?: string;
	description?: string;
	extensions?: { file: string; required?: boolean }[];
	libraries?: { name: string; required?: boolean }[];
	name?: string;
	natives?: string[];
	/** Extra strings in the plugin's memory. */
	strings?: string[];
	version?: string;
}

const u32 = (...values: number[]) => {
	const out = Buffer.alloc(values.length * 4);
	for (const [i, value] of values.entries()) {
		out.writeUInt32LE(value, i * 4);
	}
	return out;
};

/** Strings and structs of a plugin's memory; address 0 is the empty string. */
class Memory {
	private readonly parts: Buffer[] = [u32(0)];
	size = 4;

	add(bytes: Buffer): number {
		const at = this.size;
		const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
		bytes.copy(padded);
		this.parts.push(padded);
		this.size += padded.length;
		return at;
	}

	text(value: string | undefined): number {
		return value ? this.add(Buffer.from(`${value}\0`, "utf8")) : 0;
	}

	bytes(): Buffer {
		return Buffer.concat(this.parts);
	}
}

export function fakeSmx(plugin: FakePlugin = {}, packed = true) {
	const memory = new Memory();
	const names: string[] = [];
	const nameAt = (name: string) => {
		const at = names.reduce((sum, item) => sum + item.length + 1, 0);
		names.push(name);
		return at;
	};
	const pubvars: Buffer[] = [];
	const publish = (name: string, at: number) =>
		pubvars.push(u32(at, nameAt(name)));

	for (const text of plugin.strings ?? []) {
		memory.text(text);
	}
	const info = [
		plugin.name,
		plugin.description,
		plugin.author,
		plugin.version,
	].map((value) => memory.text(value));
	publish("myinfo", memory.add(u32(...info, 0)));
	for (const { file, required = true } of plugin.extensions ?? []) {
		const at = memory.text(file);
		publish(`__ext_${file}`, memory.add(u32(at, at, 1, required ? 1 : 0)));
	}
	for (const { name, required = true } of plugin.libraries ?? []) {
		const at = memory.text(name);
		const file = memory.text(`${name}.smx`);
		publish(`__pl_${name}`, memory.add(u32(at, file, required ? 1 : 0)));
	}
	const natives = Buffer.concat(
		(plugin.natives ?? []).map((name) => u32(nameAt(name)))
	);
	const data = memory.bytes();
	const sections: [string, Buffer][] = [
		[".code", u32(0, 0, 0, 0)],
		[".data", Buffer.concat([u32(data.length, data.length, 12), data])],
		[".pubvars", Buffer.concat(pubvars)],
		[".natives", natives],
		[".names", Buffer.from(names.map((name) => `${name}\0`).join(""))],
	];

	const labels = Buffer.from(sections.map(([name]) => `${name}\0`).join(""));
	const labelsAt = 24 + sections.length * 12;
	const dataAt = labelsAt + labels.length;
	const rows: Buffer[] = [];
	let label = 0;
	let offset = dataAt;
	for (const [name, bytes] of sections) {
		rows.push(u32(label, offset, bytes.length));
		label += name.length + 1;
		offset += bytes.length;
	}
	const body = Buffer.concat(sections.map(([, bytes]) => bytes));
	const stored = packed ? deflateSync(body) : body;
	const header = Buffer.alloc(24);
	header.writeUInt32LE(0x53_50_46_46, 0);
	header.writeUInt16LE(0x01_02, 4);
	header.writeUInt8(packed ? 1 : 0, 6);
	header.writeUInt32LE(dataAt + stored.length, 7);
	header.writeUInt32LE(dataAt + body.length, 11);
	header.writeUInt8(sections.length, 15);
	header.writeUInt32LE(labelsAt, 16);
	header.writeUInt32LE(dataAt, 20);
	return new Uint8Array(Buffer.concat([header, ...rows, labels, stored]));
}
