/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	MAP_ADD_STEPS,
	type MapAddServerState,
	type MapAddState,
	type MapAddStepId,
} from "@hype/contracts/staff-map-adds";
import type { PoolServer } from "@hype/contracts/staff-map-pools";

import {
	addState,
	doneCounts,
	filesMissing,
	isAdded,
	needsLook,
	stopText,
} from "./map-add-state";
import { NO_PLACES, pickedNames, reachedServers } from "./places";

const add = (
	states: Partial<Record<MapAddStepId, MapAddState>>,
	open: boolean,
	servers: MapAddServerState[] = []
) => ({
	canRetry: false,
	open,
	servers: servers.map((state, n) => ({
		message: "",
		serverId: `s${n}`,
		state,
	})),
	source: "upload" as const,
	steps: MAP_ADD_STEPS.map((id) => ({
		at: null,
		id,
		message: "",
		state: states[id] ?? "pending",
	})),
});
const ALL_DONE = {
	check: "done",
	fetch: "done",
	pools: "skipped",
	record: "done",
	servers: "done",
	store: "done",
} as const;

describe("addState", () => {
	test("an upload that was never started is no failure", () => {
		const waiting = add({}, false);
		expect(filesMissing(waiting)).toBe(true);
		expect(addState(waiting).label).toBe("Files not here yet");
		expect(needsLook(waiting)).toBe(false);
		expect(addState({ ...waiting, source: "workshop" }).label).toBe("Stopped");
	});

	test("follows the job", () => {
		expect(addState(add({}, true)).label).toBe("Working");
		expect(addState(add({ fetch: "done" }, true)).label).toBe("Working");
		expect(addState(add(ALL_DONE, false, ["done", "offline"])).label).toBe(
			"Done"
		);
	});

	test("a failure the job still works on is not final", () => {
		const failed = { check: "done", fetch: "done", store: "failed" } as const;
		expect(addState(add(failed, true)).label).toBe("Trying again");
		expect(addState(add(failed, false))).toEqual({
			label: "Failed",
			tone: "bad",
		});
		expect(addState(add(ALL_DONE, false, ["done", "failed"])).label).toBe(
			"Failed"
		);
	});

	test("waiting needs a look", () => {
		const waiting = add({ fetch: "done", store: "waiting" }, true);
		expect(addState(waiting).label).toBe("Waiting");
		expect(needsLook(waiting)).toBe(true);
	});
});

test("stopText tells what stays, and only an unfinished add can be stopped", () => {
	expect(stopText(add({ fetch: "done" }, true))).toContain("No server got");
	const stored = add({ record: "done", store: "done" }, true);
	expect(stopText(stored)).toContain(
		"stays: the files on the download storage, its name in the map list."
	);
	expect(isAdded(stored)).toBe(false);
	expect(isAdded(add(ALL_DONE, false))).toBe(true);
});

test("doneCounts counts skipped steps, not servers that are off", () => {
	expect(doneCounts(add(ALL_DONE, false, ["done", "offline"]))).toEqual({
		servers: 1,
		steps: MAP_ADD_STEPS.length,
	});
});

const server = (
	id: string,
	poolId: string | null,
	template: PoolServer["template"] = null
): PoolServer => ({
	address: "",
	countryId: "",
	enabled: true,
	flagId: "",
	id,
	name: id,
	poolId,
	readAt: null,
	readRevision: null,
	region: "",
	template,
});

test("reachedServers: ticked ones, those of a template and of a pool, once", () => {
	const servers = [
		server("a", "p1"),
		server("b", "p2", { id: "t1", name: "One", poolId: "p1" }),
		server("c", "p2", { id: "t2", name: "Two", poolId: null }),
		server("d", null),
	];
	const reach = (places: Partial<typeof NO_PLACES>) =>
		reachedServers({ ...NO_PLACES, ...places }, servers).map(({ id }) => id);
	expect(reach({})).toEqual([]);
	expect(reach({ poolIds: ["p1"] })).toEqual(["a", "b"]);
	expect(reach({ poolIds: ["p2"], serverIds: ["c", "d"] })).toEqual(["c", "d"]);
	expect(reach({ templateIds: ["t1"] })).toEqual(["b"]);
});

test("pickedNames shortens a long list", () => {
	const rows = ["A", "B", "C", "D"].map((name) => ({ id: name, name }));
	expect(pickedNames(rows, ["B", "A"])).toBe("A, B");
	expect(pickedNames(rows, ["A", "B", "C", "D"])).toBe("A, B, C and 1 more");
});
