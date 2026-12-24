import { describe, expect, test } from "bun:test";

import type {
	MapPoolSummary,
	PoolServer,
} from "@hype/contracts/staff-map-pools";

import {
	assignText,
	playedPoolId,
	playedPools,
	poolFromTemplate,
	serverState,
} from "./pool-server-state";

const pool = { id: "p1", revision: 4 };
const server = (patch: Partial<PoolServer>): PoolServer => ({
	address: "play.example.com:27015",
	countryId: "SG",
	enabled: true,
	flagId: "",
	id: "s1",
	name: "play.example.com:27015",
	poolId: "p1",
	readAt: null,
	readRevision: null,
	region: "SEA",
	template: null,
	...patch,
});

describe("serverState", () => {
	test("from its own file to the newest version", () => {
		expect(serverState(server({ poolId: null }), undefined).label).toBe(
			"Own rotation file"
		);
		expect(serverState(server({}), pool).label).toBe("Not read yet");
		expect(serverState(server({ readRevision: 3 }), pool).label).toBe(
			"Has version 3 of 4"
		);
		expect(serverState(server({ readRevision: 4 }), pool)).toEqual({
			label: "Up to date",
			tone: "good",
		});
	});
});

describe("a server on a template", () => {
	const template = { id: "t1", name: "MvM", poolId: "p2" };

	test("plays the pool of its template", () => {
		const on = server({ readRevision: 4, template });
		expect(playedPoolId(on)).toBe("p2");
		expect(poolFromTemplate(on)).toBe(true);
		expect(serverState(on, pool).label).toBe("From template MvM");
		expect(serverState(on, { id: "p2", revision: 4 }).label).toBe("Up to date");
	});

	test("keeps its own pool when the template has none", () => {
		const on = server({ template: { ...template, poolId: null } });
		expect(playedPoolId(on)).toBe("p1");
		expect(poolFromTemplate(on)).toBe(false);
	});
});

describe("playedPools", () => {
	const summary = (id: string): MapPoolSummary => ({
		description: "",
		id,
		mapCount: 1,
		name: id,
		revision: 1,
		serverIds: [],
		updatedAt: null,
	});

	test("counts the servers of a template too", () => {
		const template = { id: "t1", name: "MvM", poolId: "p2" };
		const pools = playedPools({
			items: [summary("p1"), summary("p2"), summary("p3")],
			servers: [
				server({}),
				server({ id: "s2", template }),
				server({ id: "s3", poolId: null, template }),
				server({ id: "s4", poolId: null }),
			],
		});
		expect(pools.map(({ servers }) => servers)).toEqual([1, 2, 0]);
	});
});

describe("assignText", () => {
	test("names only what happens", () => {
		expect(assignText(1, 0)).toStartWith("1 server starts to use this pool. A");
		expect(assignText(0, 2)).toStartWith(
			"2 servers go back to their own rotation file. A"
		);
		expect(assignText(2, 1)).toContain(
			"2 servers start to use this pool. 1 server goes back to its own"
		);
	});
});
