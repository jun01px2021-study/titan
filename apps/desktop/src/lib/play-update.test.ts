import { expect, test } from "bun:test";

import { updateLine, updateTip } from "./play-update";
import type { ProgressEvent } from "./types";

const core = { key: "core", name: "Titan Core" };
const maps = { key: "maps", name: "Titan Maps" };

const at = (
	key: string,
	phase: ProgressEvent["phase"],
	bytesDone: number
): ProgressEvent => ({
	bytesDone,
	bytesPerSec: 0,
	bytesTotal: 200,
	filesDone: 0,
	filesTotal: 0,
	key,
	message: null,
	phase,
});

test("PLAY names the pack being updated and how far it is", () => {
	expect(updateLine([], {})).toBe("");
	expect(updateLine([core, maps], {})).toBe("Titan Core");
	expect(
		updateLine([core, maps], { core: at("core", "downloading", 90) })
	).toBe("45% · Titan Core");
	expect(
		updateLine([core, maps], { maps: at("maps", "downloading", 20) })
	).toBe("10% · Titan Maps");
	// The last result of an earlier try says nothing about this one.
	expect(updateLine([core], { core: at("core", "failed", 90) })).toBe(
		"Titan Core"
	);
});

test("PLAY's tooltip says that TF2 starts afterwards", () => {
	expect(updateTip([core])).toBe("Updating Titan Core, then TF2 starts");
	expect(updateTip([core, maps])).toBe(
		"Updating Titan Core and 1 more, then TF2 starts"
	);
});
