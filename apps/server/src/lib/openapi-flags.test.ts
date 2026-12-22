// The OpenAPI document leaves out routes behind a flag that is off by default
// (a hidden feature is not listed before it ships); tests that probe every
// route can still ask for the hidden ones.
import { describe, expect, test } from "bun:test";
import { Hono, type MiddlewareHandler } from "hono";

import { testDbUrl } from "../services/commerce/test-helpers";
import type { AppEnv } from "./http";
import { tagRoute } from "./route-meta";

// The flag service connects to DATABASE_URL on import; nothing is read here.
process.env.DATABASE_URL = testDbUrl("openapi-flags");
process.env.JOBS_ENABLED = "false";
const { API_INFO, generateOpenApi } = await import("./openapi");

// Tagged like requireFlag() of a flag that is off by default; every flag
// registered today is on by default.
const offByDefault = tagRoute<MiddlewareHandler<AppEnv>>(
	(_c, next) => next(),
	{ kind: "flag", listed: false }
);
const hidden = new Hono<AppEnv>()
	.use(offByDefault)
	.get("/", (c) => c.json({}))
	.post("/move", (c) => c.json({}));
const shown = new Hono<AppEnv>().get("/", (c) => c.json({}));
const app = new Hono<AppEnv>()
	.route("/api/hidden", hidden)
	.route("/api/shown", shown);

const pathsOf = (includeUnlisted?: boolean) =>
	Object.keys(generateOpenApi(app, API_INFO, { includeUnlisted }).paths);

describe("routes behind a flag in the OpenAPI document", () => {
	test("a flag that is off by default hides its routes", () => {
		const paths = pathsOf();
		expect(paths).toContain("/api/shown");
		expect(paths).not.toContain("/api/hidden");
		expect(paths).not.toContain("/api/hidden/move");
	});

	test("includeUnlisted lists them", () => {
		const paths = pathsOf(true);
		expect(paths).toContain("/api/hidden");
		expect(paths).toContain("/api/hidden/move");
		expect(paths).toContain("/api/shown");
	});
});
