// Route manifest: every `src/app/**/page.tsx`, with route groups stripped and
// dynamic segments resolved from the demo seed's ids (`seed-ids.json`,
// written by `bun run db:seed:demo --ids-out`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { APP_DIR, SEED_IDS_FILE } from "./env";

export type Role = "signed-out" | "user" | "admin";

/** Who may see a page (drives the expected status per role). */
export type Access =
	/** Anyone. */
	| "public"
	/** Signed-in users; signed out → /login redirect or the sign-in prompt. */
	| "user"
	/** Staff console (mod+): signed out → /login, user → 404. */
	| "staff"
	/** Root only (admin → 404). */
	| "root"
	/** Staff-only editor pages outside /admin: user → 404 (or 403 page). */
	| "editor"
	/** Owned resources (ticket, invoice, sponsored server): owner + staff. */
	| "owner"
	/** Only for the member or author it belongs to: 404 for everyone else. */
	| "member"
	/** Design previews and worker pages: always 404 in a production build. */
	| "development"
	/** Forwards to another page (any non-error outcome). */
	| "redirect";

export interface RouteEntry {
	access: Access;
	/** Concrete URL path to visit. */
	path: string;
	/** Route pattern relative to src/app without groups, e.g. `/forum/thread/[id]`. */
	pattern: string;
	/** Status pages (banned/maintenance/…) and the in-game welcome page have no site shell. */
	standalone: boolean;
	/** Dynamic segment(s) could not be resolved from the seed ids. */
	unresolved: boolean;
}

export interface SeedIds {
	people: {
		id: string;
		key: string;
		name: string;
		role: string;
		steamId: string;
	}[];
	routes: Record<string, string>;
}

export function loadSeedIds(): SeedIds {
	return JSON.parse(readFileSync(SEED_IDS_FILE, "utf8")) as SeedIds;
}

function findPages(dir: string, out: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		// `@modal` and other slots are drawn over a page: they have no URL of their own.
		if (name.startsWith("@")) {
			continue;
		}
		if (statSync(full).isDirectory()) {
			findPages(full, out);
		} else if (name === "page.tsx") {
			out.push(full);
		}
	}
	return out;
}

/** `(site)/forum/thread/[id]/page.tsx` → `/forum/thread/[id]`. */
export function patternOf(file: string): string {
	const segments = relative(APP_DIR, file)
		.split(sep)
		.slice(0, -1)
		.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
	return `/${segments.join("/")}`;
}

const EDITOR_PATTERNS = [
	/^\/blog\/new$/,
	/^\/blog\/\[id\]\/edit$/,
	/^\/calendar\/new$/,
	/^\/calendar\/\[id\]\/edit$/,
];
const OWNER_PATTERNS = [
	/^\/tickets\/\[number\]$/,
	/^\/servers\/sponsored\/invoices\//,
	/^\/servers\/sponsored\/manage\/\[id\]$/,
	/^\/servers\/sponsored\/servers\/\[number\]$/,
	/^\/events\/\[id\]\/edit$/,
	/^\/forum\/votes\/\[id\]\/edit$/,
	/^\/workshop\/\[id\]\/edit$/,
	/^\/workshop\/collections\/\[id\]\/edit$/,
	/^\/forum\/thread\/\[id\]\/edit$/,
];

/** Pages that send a signed-out visitor to /login in a way SIGN_IN_RE misses. */
const SIGNED_IN_PATTERNS = [
	/^\/connect\/authorize$/,
	/^\/workshop\/contracts\/mine$/,
];

const MEMBER_PATTERNS = [
	/^\/activity\/\[id\]\/insights$/,
	/^\/blog\/drafts(?:\/|$)/,
	/^\/guilds\/\[tag\]\/results$/,
];
/** A page that ends in a 404 as soon as it runs in a production build. */
const DEVELOPMENT_RE =
	/NODE_ENV === ["'`]production["'`]\)\s*\{\s*notFound\(\)/;
/** The render worker's page: a 404 without the worker's query. */
const WORKER_PATTERNS = [/^\/render\/worn$/];

/**
 * Root-only admin pages: `requireAdminRole("root")` / `<AdminShell minRole="root">`
 * in the page, or a page whose staff API is root-only (sponsored servers and
 * invoices) and 404s through `StaffDenied` for an admin.
 */
const ROOT_GATE_RE =
	/requireAdminRole\(\s*["'`]root["'`]|minRole=["'`]root["'`]/;
const ROOT_PATTERNS = [
	/^\/admin\/items\/new$/,
	/^\/admin\/support\/invoices(?:\/|$)/,
	/^\/admin\/support\/servers(?:\/|$)/,
];

/** Pages that gate on the session: sign-in prompt or a /login redirect. */
const SIGN_IN_RE = /SignInRequired|redirect\(\s*["'`]\/login/;
/** Pages outside /admin that 404 below a staff role. */
const STAFF_GATE_RE = /hasRole\([^)]*["'`](?:mod|admin|root)["'`]\)/;
/** Pages that only forward elsewhere (outcome = wherever they point). */
const REDIRECT_RE = /\b(?:permanentRedirect|redirect)\(\s*["'`]\/(?!login)/;

function accessOf(pattern: string, source: string): Access {
	if (
		DEVELOPMENT_RE.test(source) ||
		WORKER_PATTERNS.some((re) => re.test(pattern))
	) {
		return "development";
	}
	if (
		pattern.startsWith("/admin") &&
		(ROOT_PATTERNS.some((re) => re.test(pattern)) || ROOT_GATE_RE.test(source))
	) {
		return "root";
	}
	if (pattern.startsWith("/admin")) {
		return "staff";
	}
	if (EDITOR_PATTERNS.some((re) => re.test(pattern))) {
		return "editor";
	}
	if (OWNER_PATTERNS.some((re) => re.test(pattern))) {
		return "owner";
	}
	if (MEMBER_PATTERNS.some((re) => re.test(pattern))) {
		return "member";
	}
	if (STAFF_GATE_RE.test(source) && source.includes("notFound()")) {
		return "editor";
	}
	if (
		SIGN_IN_RE.test(source) ||
		SIGNED_IN_PATTERNS.some((re) => re.test(pattern))
	) {
		return "user";
	}
	if (REDIRECT_RE.test(source)) {
		return "redirect";
	}
	return "public";
}

/** Settings pages are gated by `settings/layout.tsx`. */
function gateSource(file: string): string {
	let source = readFileSync(file, "utf8");
	if (file.includes(`${sep}settings${sep}`)) {
		source += readFileSync(
			join(APP_DIR, "(site)", "settings", "layout.tsx"),
			"utf8"
		);
	}
	return source;
}

export function buildManifest(ids: SeedIds): RouteEntry[] {
	const entries = findPages(APP_DIR).map((file) => {
		const pattern = patternOf(file);
		let unresolved = false;
		// Resolve each `[param]` by the longest pattern prefix that has an id.
		let path = pattern;
		const dynamic = [...pattern.matchAll(/\[([^\]]+)\]/g)];
		for (const match of dynamic) {
			const upTo = pattern.slice(1, (match.index ?? 0) + match[0].length);
			const value = ids.routes[upTo];
			if (value) {
				path = path.replace(match[0], encodeURIComponent(value));
			} else {
				unresolved = true;
			}
		}
		return {
			access: accessOf(pattern, gateSource(file)),
			path: path === "/" ? "/" : path,
			pattern: pattern === "/" ? "/" : pattern,
			standalone:
				file.includes(`${sep}(status)${sep}`) ||
				file.includes(`${sep}(ingame)${sep}`),
			unresolved,
		};
	});
	return entries.sort((a, b) => a.pattern.localeCompare(b.pattern));
}

/** `error` = 5xx or a rendered error boundary; never an expected outcome. */
export type Outcome = "ok" | "login" | "not-found" | "forbidden" | "error";

/** What each role should get for a page with this access level. */
export const EXPECTED: Record<Access, Record<Role, Outcome[]>> = {
	development: {
		admin: ["not-found"],
		"signed-out": ["not-found"],
		user: ["not-found"],
	},
	editor: {
		admin: ["ok"],
		"signed-out": ["login", "ok", "not-found", "forbidden"],
		user: ["not-found", "forbidden", "ok"],
	},
	member: {
		admin: ["ok", "not-found"],
		"signed-out": ["login", "not-found"],
		user: ["ok", "not-found"],
	},
	owner: {
		admin: ["ok", "not-found", "forbidden"],
		"signed-out": ["login", "ok", "not-found"],
		user: ["ok"],
	},
	public: { admin: ["ok"], "signed-out": ["ok"], user: ["ok"] },
	redirect: {
		admin: ["ok", "login"],
		"signed-out": ["ok", "login"],
		user: ["ok", "login"],
	},
	root: { admin: ["not-found"], "signed-out": ["login"], user: ["not-found"] },
	staff: { admin: ["ok"], "signed-out": ["login"], user: ["not-found"] },
	user: { admin: ["ok"], "signed-out": ["login", "ok"], user: ["ok"] },
};

/** Filesystem-safe name for screenshots: `/forum/thread/[id]` → `forum__thread__[id]`. */
export const routeSlug = (pattern: string) =>
	pattern === "/" ? "index" : pattern.slice(1).replaceAll("/", "__");
