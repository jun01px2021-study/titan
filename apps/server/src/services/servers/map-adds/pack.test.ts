import { describe, expect, test } from "bun:test";

import { inPieces } from "./bytes";
import { streamOf } from "./fakes.testing";
import { packMap } from "./pack";

const text = (value: string) => new TextEncoder().encode(value);

async function read(chunks: AsyncIterable<Uint8Array>): Promise<string[]> {
	const out: string[] = [];
	for await (const chunk of chunks) {
		out.push(new TextDecoder().decode(chunk));
	}
	return out;
}

describe("inPieces", () => {
	test("cuts and joins chunks to one size, only the last one smaller", async () => {
		const chunks = streamOf(text("ab"), text("cdefgh"), text(""), text("i"));
		expect(await read(inPieces(chunks, 4))).toEqual(["abcd", "efgh", "i"]);
	});

	test("gives nothing for nothing", async () => {
		expect(await read(inPieces(streamOf(), 4))).toEqual([]);
	});
});

describe("packMap", () => {
	test("sends the file through the tool, in parts", async () => {
		const parts = packMap(streamOf(text("abc"), text("defgh")), {
			command: ["cat"],
			partBytes: 5,
		});
		expect(await read(parts)).toEqual(["abcde", "fgh"]);
	});

	test("refuses more than the servers download", async () => {
		const parts = packMap(streamOf(text("abcdefgh")), {
			command: ["cat"],
			max: 5,
		});
		await expect(read(parts)).rejects.toThrow("more than our servers download");
	});

	test("a source that breaks is the problem, not half a file", async () => {
		async function* broken() {
			yield* streamOf(text("abc"));
			throw new Error("the bucket went away");
		}
		await expect(read(packMap(broken(), { command: ["cat"] }))).rejects.toThrow(
			"the bucket went away"
		);
	});

	test("says that the tool is not there", async () => {
		const parts = packMap(streamOf(text("abc")), { command: ["no-such-tool"] });
		await expect(read(parts)).rejects.toThrow(
			"no-such-tool is not installed on the API server."
		);
	});
});
