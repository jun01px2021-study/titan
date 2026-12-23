import { describe, expect, test } from "bun:test";

import { record, redo, startHistory, undo, waveAfterStep } from "./history";
import { type Mission, newMission, newWave } from "./mission";

describe("undo and redo", () => {
	test("go back and forward through every change", () => {
		const two = record(record(startHistory("a"), "b"), "c");
		const back = undo(undo(two));
		expect(back.present).toBe("a");
		expect(undo(back)).toBe(back);
		const on = redo(redo(back));
		expect(on.present).toBe("c");
		expect(redo(on)).toBe(on);
	});

	test("a new change drops the steps ahead", () => {
		const other = record(undo(record(startHistory("a"), "b")), "x");
		expect(redo(other)).toBe(other);
		expect(undo(other).present).toBe("a");
	});

	test("typing in one field is one step", () => {
		let history = record(startHistory(""), "g", 1);
		history = record(history, "gi", 1);
		history = record(history, "gia", 1);
		history = record(history, "gia, 5", 2);
		history = undo(history);
		expect(history.present).toBe("gia");
		expect(undo(history).present).toBe("");
	});

	test("typing after an undo is a step of its own", () => {
		const back = undo(record(record(startHistory("a"), "b", 1), "c", 2));
		expect(undo(record(back, "d", 1)).present).toBe("b");
	});

	test("two changes that are not typing are two steps", () => {
		const history = record(record(startHistory(0), 1), 2);
		expect(undo(history).present).toBe(1);
	});

	test("no change is no step", () => {
		const history = record(startHistory("a"), "b");
		expect(record(history, "b")).toBe(history);
	});

	test("the oldest steps are forgotten", () => {
		let history = startHistory(0);
		for (let i = 1; i <= 500; i += 1) {
			history = record(history, i);
		}
		expect(history.past).toHaveLength(200);
		expect(history.past[0]).toBe(300);
	});
});

describe("the wave open after a step", () => {
	const [a, b, c] = [newWave(), newWave(), newWave()];
	const mission = (waves: Mission["waves"]): Mission => ({
		...newMission(),
		waves,
	});
	const all = mission([a, b, c]);

	test("is the one that changed", () => {
		const after = mission([a, b, { ...c, waitWhenDone: "1" }]);
		expect(waveAfterStep(all, after, a.id)).toBe(c.id);
	});

	test("stays when it changed too, or when no wave did", () => {
		const after = mission([
			{ ...a, relays: false },
			{ ...b, relays: false },
		]);
		expect(waveAfterStep(all, after, b.id)).toBe(b.id);
		expect(waveAfterStep(all, mission([c, a, b]), b.id)).toBe(b.id);
	});

	test("is a wave that came back, or the neighbour of one that went", () => {
		expect(waveAfterStep(mission([a, c]), all, a.id)).toBe(b.id);
		expect(waveAfterStep(all, mission([a, b]), c.id)).toBe(b.id);
		expect(waveAfterStep(mission([a]), mission([]), a.id)).toBeUndefined();
	});
});
