// The saved staff access as the guards read it (#498): the built-in roles over
// an empty collection, how soon a save of another process is seen, and what
// applies while the database can't be read.
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	spyOn,
	test,
} from "bun:test";
import { accessRole, STAFF_ACCESS_KEYS } from "@hype/contracts/staff-access";
import { mongoose, StaffAccessModel } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

// The server modules connect to DATABASE_URL on import.
process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const {
	clearStaffAccessCache,
	mayUse,
	readStaffAccess,
	requiredRole,
	savedFrom,
	STAFF_ACCESS_CACHE_MS,
	savedStaffAccess,
} = await import("./staff-access");

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await StaffAccessModel.deleteMany({});
	clearStaffAccessCache();
});

let restore: (() => void) | null = null;
afterEach(() => {
	restore?.();
	restore = null;
});

/** The database stops answering until the returned function is called. */
function databaseDown(): () => void {
	const find = spyOn(StaffAccessModel, "find").mockImplementation(() => {
		throw new Error("no connection");
	});
	restore = () => find.mockRestore();
	return restore;
}

describe("reading", () => {
	test("nothing saved: the built-in roles", async () => {
		expect(await savedStaffAccess()).toEqual({});
		expect(await requiredRole("gallery")).toBe("mod");
		expect(await requiredRole("siteAlerts")).toBe("admin");
	});

	test("rows that are not on the list, or not a staff role, do not count", () => {
		expect(
			savedFrom([
				{ key: "staff", role: "mod" },
				{ key: "toString", role: "mod" },
				{ key: "siteAlerts", role: "user" },
				{ key: "gallery", role: "admin" },
			])
		).toEqual({ gallery: "admin" });
	});

	test("a save by another process is read within the cache time", async () => {
		const start = 1_000_000;
		expect(await savedStaffAccess(start)).toEqual({});
		await StaffAccessModel.create({ key: "gallery", role: "admin" });
		expect(await savedStaffAccess(start + STAFF_ACCESS_CACHE_MS - 1)).toEqual(
			{}
		);
		expect(await savedStaffAccess(start + STAFF_ACCESS_CACHE_MS)).toEqual({
			gallery: "admin",
		});
	});

	test("players never pass, whatever is saved", async () => {
		await StaffAccessModel.create({ key: "siteAlerts", role: "mod" });
		expect(await mayUse("user", "siteAlerts")).toBe(false);
		expect(await mayUse(null, "siteAlerts")).toBe(false);
		expect(await mayUse("mod", "siteAlerts")).toBe(true);
	});
});

describe("while the database can't be read", () => {
	test("owners only, whatever was read before, until it answers again", async () => {
		await StaffAccessModel.create({ key: "siteAlerts", role: "mod" });
		expect(await mayUse("mod", "siteAlerts")).toBe(true);
		const up = databaseDown();
		clearStaffAccessCache();
		const during = await savedStaffAccess();
		for (const key of STAFF_ACCESS_KEYS) {
			expect(accessRole(key, during)).toBe("root");
		}
		expect(await mayUse("admin", "updates")).toBe(false);
		expect(await mayUse("root", "updates")).toBe(true);
		up();
		expect(await requiredRole("siteAlerts")).toBe("mod");
		expect(await requiredRole("updates")).toBe("mod");
	});

	test("the page gets the error, not a made-up list", async () => {
		databaseDown();
		await expect(readStaffAccess()).rejects.toThrow("no connection");
	});
});
