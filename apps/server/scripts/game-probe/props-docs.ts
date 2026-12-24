// Property: the game docs match the live routes.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { type Prop, probe, rec } from "./context";
import { http } from "./lib";
import { BASE, REPO } from "./options";

const QUERY_RE = /\?.*$/;
const TRAILING_STAR_RE = /\*$/;
/** Relative paths in docs/game that are not /api/game/v1 routes. */
const ELSEWHERE_RE = /^GET \/(healthz|rank)$/;

/** docs/game/*.md routes vs the live route table (OpenAPI). */
export const docs: Prop = async () => {
	const res = await http<{ paths: Record<string, Record<string, unknown>> }>(
		probe,
		"docs",
		"GET",
		"/api/openapi.json"
	);
	const live = new Set<string>();
	for (const [path, ops] of Object.entries(res.body?.paths ?? {})) {
		if (!path.startsWith(BASE)) {
			continue;
		}
		for (const m of Object.keys(ops)) {
			live.add(
				`${m.toUpperCase()} ${path.slice(BASE.length).replace(/\{(\w+)\}/g, ":$1")}`
			);
		}
	}
	const norm = (p: string) =>
		p
			.replace(QUERY_RE, "")
			.replace(/:steamId64|:id(?=\/|$)/g, ":param")
			.replace(/:[A-Za-z]+/g, ":param")
			.replace(TRAILING_STAR_RE, "");
	const docFiles = [
		join(REPO, "docs/game/API.md"),
		join(REPO, "docs/game/ARCHITECTURE.md"),
		...readdirSync(join(REPO, "docs/game/api")).map((f) =>
			join(REPO, "docs/game/api", f)
		),
	];
	const documented = new Set<string>();
	for (const f of docFiles) {
		const text = readFileSync(f, "utf8");
		for (const m of text.matchAll(
			/`(GET|POST|PUT|PATCH|DELETE) (\/[^`\s]*)`/g
		)) {
			let path = m[2] as string;
			if (path.startsWith(BASE)) {
				path = path.slice(BASE.length);
			} else if (path.startsWith("/api/")) {
				continue;
			}
			documented.add(`${m[1]} ${norm(path)}`);
		}
	}
	const liveNorm = new Map([...live].map((r) => [norm(r), r]));
	const undocumented = [...liveNorm]
		.filter(([n]) => !documented.has(n))
		.map(([, r]) => r)
		.sort();
	const dead = [...documented]
		.filter((d) => !(liveNorm.has(d) || d.includes("/admin/events?")))
		.filter((d) => !ELSEWHERE_RE.test(d))
		.sort();
	rec.check(
		"docs",
		"every live /api/game/v1 route is documented",
		undocumented.length === 0,
		{
			undocumented,
		}
	);
	rec.check("docs", "every documented route exists", dead.length === 0, {
		dead,
	});
	// API.md is by design the generated event-type reference; the routes live
	// in ARCHITECTURE.md (pinned in-process by src/routes/game/docs-routes.test.ts).
	// Request bodies documented in the spec for the JSON routes.
	const noBody = Object.entries(res.body?.paths ?? {})
		.filter(([p]) => p.startsWith(BASE) && !p.includes("/admin/"))
		.flatMap(([p, ops]) =>
			Object.entries(ops)
				.filter(
					([m, op]) =>
						m === "post" && !(op as { requestBody?: unknown }).requestBody
				)
				.map(([m]) => `${m.toUpperCase()} ${p}`)
		);
	rec.check(
		"docs",
		"every POST game route documents its request body in OpenAPI",
		noBody.length === 0,
		{
			noBody,
		}
	);
};
