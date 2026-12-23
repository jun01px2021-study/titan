// Filters and sorting of the contracts hub over HTTP: the query narrows and
// orders `view.ids` (every card stays in `contracts`), each chip carries its
// count, and a saved view comes back with `use=saved`. Abuse cases: a
// visitor saving, a broken body, unknown values in the URL.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { HUB_GEM_CENTS } from "@hype/contracts/contracts-hub-filter";
import type { HubView } from "@hype/contracts/contracts-hub-view";
import { HubViewModel, mongoose } from "@hype/db";
import { SELL_GEM_CREDIT_CENTS } from "../../services/commerce/constants";
import {
	player,
	runOf,
	seedContract,
} from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { hubHarness } from "../../testing/hub-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { codeOf, hubOf, send } = await hubHarness();

setDefaultTimeout(60_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const countOf = (
	facets: Record<string, { count: number; value: string }[]>,
	facet: string,
	value: string
) => facets[facet]?.find((f) => f.value === value)?.count;

describe("GET /hub with filters", () => {
	test("kind, text and sort run on the server, chips count the rest", async () => {
		const me = await player(500, 0);
		const job = await seedContract("Street Sweeper", { category: "job" });
		await seedContract("Alley Cleaner", { category: "job", level: 5 });
		await seedContract("Rank S", { category: "class", tier: "s" });
		const runId = await runOf(me, job, "active");

		const all = await hubOf(await send("GET", "/hub", me.userId));
		expect(all.view?.ids).toHaveLength(all.contracts.length);
		expect(all.view?.filter.status).toEqual(["new", "active", "ready"]);
		expect(all.view?.total).toBe(all.contracts.length);

		const jobs = await hubOf(
			await send("GET", "/hub?kind=job&sort=difficulty", me.userId)
		);
		const names = (ids: string[] = []) =>
			ids.map((id) => jobs.contracts.find((c) => c.id === id)?.name);
		expect(jobs.contracts.length).toBe(all.contracts.length);
		// Level 5 first; the held run and its board copy are both level 3.
		expect(names(jobs.view?.ids)).toEqual([
			"Alley Cleaner",
			"Street Sweeper",
			"Street Sweeper",
		]);
		expect(jobs.view?.filter).toMatchObject({
			kind: ["job"],
			sort: "difficulty",
		});
		// The kind chips count with the kind filter itself left out.
		expect(countOf(jobs.view?.facets ?? {}, "kind", "class")).toBe(1);
		expect(countOf(jobs.view?.facets ?? {}, "kind", "job")).toBe(3);
		expect(countOf(jobs.view?.facets ?? {}, "status", "active")).toBe(1);

		const found = await hubOf(
			await send("GET", "/hub?q=street%20sweep&status=active", me.userId)
		);
		expect(found.view?.ids).toEqual([String(runId)]);

		const odd = await hubOf(
			await send("GET", "/hub?kind=boss,job&sort=nope&status=any", me.userId)
		);
		expect(odd.view?.filter).toMatchObject({
			kind: ["job"],
			sort: "board",
			status: [],
		});
	});

	test("a saved view comes back with use=saved, only for its owner", async () => {
		const me = await player(0, 0);
		const other = await player(0, 0);
		await seedContract("Rank S", { category: "class", tier: "s" });
		await seedContract("Street Sweeper", { category: "job" });
		const view: HubView = {
			cls: [],
			from: [],
			kind: ["class"],
			layout: "list",
			level: [],
			map: [],
			mode: [],
			q: "",
			reward: [],
			sort: "az",
			status: ["new"],
			tier: [],
			time: [],
			track: [],
		};
		const saved = await send("PUT", "/hub/view", me.userId, view);
		expect(saved.status).toBe(200);
		expect(await saved.json()).toEqual(view);
		const row = await HubViewModel.findOne({ userId: me.userId }).lean();
		expect(row?.query).toBe("status=new&kind=class&sort=az&layout=list");

		const mine = await hubOf(await send("GET", "/hub?use=saved", me.userId));
		expect(mine.view?.filter).toEqual(view);
		expect(mine.view?.ids).toHaveLength(1);
		const theirs = await hubOf(
			await send("GET", "/hub?use=saved", other.userId)
		);
		expect(theirs.view?.filter.kind).toEqual([]);

		expect((await send("PUT", "/hub/view", null, view)).status).toBe(401);
		const broken = await send("PUT", "/hub/view", me.userId, {
			...view,
			sort: "random",
		});
		expect(broken.status).toBe(400);
		expect(await codeOf(broken)).toBe("VALIDATION_ERROR");
	});
});

test("the page weighs a gem reward as the shop pays for it", () => {
	expect(HUB_GEM_CENTS).toBe(SELL_GEM_CREDIT_CENTS);
});
