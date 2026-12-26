// A launcher pack never ships a Git LFS pointer in place of a file (#2286).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { scanContent } from "./scan";

const POINTER = `version https://git-lfs.github.com/spec/v1
oid sha256:${"a".repeat(64)}
size 17434941
`;

describe("Git LFS pointers in a pack (#2286)", () => {
	let root = "";
	const scan = () =>
		scanContent({
			baseUrl: "https://downloads.titan.tf/content/maps",
			dirs: ["maps"],
			root,
		});

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), "scan-pointer-"));
		await mkdir(join(root, "maps"));
		await writeFile(join(root, "maps/mvm_good.bsp"), "VBSP");
	});
	afterAll(() => rm(root, { force: true, recursive: true }));

	test("a real file passes, a pointer stops the build and is named", async () => {
		const { files } = await scan();
		expect(files.map((file) => file.path)).toEqual(["maps/mvm_good.bsp"]);
		await writeFile(join(root, "maps/mvm_pointer.bsp"), POINTER);
		await expect(scan()).rejects.toThrow("maps/mvm_pointer.bsp is a Git LFS");
	});
});
