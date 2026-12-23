/**
 * The docs site (apps/fumadocs) renders its API reference from a committed
 * copy of /api/openapi.json, so the docs build needs neither a running server
 * nor network access. `bun run openapi:export` rewrites the copy and
 * src/openapi-snapshot.test.ts fails while it is out of date.
 */

import { join } from "node:path";
import type { Hono } from "hono";
import { API_INFO, generateOpenApi } from "./openapi";

export const DOCS_SPEC_FILE = join(
	import.meta.dir,
	"../../../fumadocs/openapi.json"
);

/** An object or array whose one-line form fits this width stays on one line. */
const INLINE_WIDTH = 240;

/**
 * JSON indented with tabs, except that a small object or array (one line of
 * at most INLINE_WIDTH with its indent) stays on one line. That keeps the
 * copy readable in diffs and well under the 5 MB tracked-file limit.
 */
export function compactJson(value: unknown, indent = ""): string {
	const flat = JSON.stringify(value);
	if (
		value === null ||
		typeof value !== "object" ||
		indent.length + flat.length <= INLINE_WIDTH
	) {
		return flat;
	}
	const inner = `${indent}\t`;
	if (Array.isArray(value)) {
		const items = value.map((item) => `${inner}${compactJson(item, inner)}`);
		return `[\n${items.join(",\n")}\n${indent}]`;
	}
	const fields = Object.entries(value).map(([key, item]) => {
		const text = compactJson(item, inner);
		return `${inner}${JSON.stringify(key)}: ${text}`;
	});
	return `{\n${fields.join(",\n")}\n${indent}}`;
}

/** The snapshot text: stable key order comes from generateOpenApi itself. */
export const renderDocsSpec = (
	// biome-ignore lint/suspicious/noExplicitAny: any Hono env
	app: Hono<any, any, any>
) => {
	const spec: unknown = JSON.parse(
		JSON.stringify(generateOpenApi(app, API_INFO))
	);
	return `${compactJson(spec)}\n`;
};
