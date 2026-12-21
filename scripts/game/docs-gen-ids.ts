/**
 * Supported-ID reference of the developer docs (titantf/titan#1258): one page
 * per ID family under apps/fumadocs/content/docs/developer/ids, generated from
 * the plugins, their data tables, the game contract and SourceMod's `TFCond`
 * enum. scripts/game/docs-gen.ts writes and drift-checks these pages with the
 * other generated docs (`bun run docs:gen`, `bun run docs:gen --check`).
 *
 * The TF2 conditions come from a snapshot of SourceMod's tf2.inc, since the
 * SourceMod includes are fetched in CI, not committed. After bumping the
 * compiler (game/vendor/lock.json), refresh it from that compiler's includes:
 *
 *   bun scripts/game/docs-gen-ids.ts --tfcond <sourcemod>/scripting/include/tf2.inc
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
	parseTfCondEnum,
	renderTfCondSnapshot,
	TFCOND_SNAPSHOT,
} from "./docs-gen-ids-data";
import {
	IDS_DIR,
	idLink,
	type Page,
	renderPage,
	table,
	text,
} from "./docs-gen-ids-mdx";
import {
	attributesPage,
	conditionsPage,
	effectsPage,
	particlePages,
} from "./docs-gen-ids-tf2";
import {
	contractsPage,
	itemsPage,
	modesPage,
	morePage,
} from "./docs-gen-ids-titan";
import { ROOT } from "./plugin-deps";

const TABLE_ROW_RE = /^\| (?!---)/gmu;

/** Data rows of every table of a page. */
const rowCount = (page: Page) =>
	page.body.reduce(
		(n, part) => n + Math.max(0, (part.match(TABLE_ROW_RE)?.length ?? 1) - 1),
		0
	);

/** The family pages, in sidebar order. */
function familyPages(): Page[] {
	return [
		conditionsPage(),
		itemsPage(),
		attributesPage(),
		effectsPage(),
		...particlePages(),
		contractsPage(),
		modesPage(),
		morePage(),
	];
}

function indexPage(pages: Page[]): Page {
	return {
		body: [
			"Every ID that the titan game plugins and the API accept, one page per family. The tables are generated from the code (the plugins and their data tables, the game contract shared by the plugins and the API, and SourceMod's TF2 enums), and CI fails when one goes stale, so they always match what runs.",
			table(
				"ID families",
				["Page", "What it lists", "Entries"],
				pages.map((p) => [
					idLink(p.title, p.slug),
					text(p.description),
					String(rowCount(p)),
				])
			),
		],
		description:
			"Every ID that titan plugins and the API accept: conditions, items, attributes, effects, particles, contracts and more.",
		slug: "index",
		title: "Supported IDs",
	};
}

/** Expected content of every ID page and the folder's meta.json, by repo path. */
export function idPages(): [string, string][] {
	const pages = familyPages();
	const all = [indexPage(pages), ...pages];
	const meta = {
		pages: all.map((p) => p.slug),
		title: "Supported IDs",
	};
	return [
		...all.map((p): [string, string] => [
			`${IDS_DIR}/${p.slug}.mdx`,
			renderPage(p),
		]),
		[`${IDS_DIR}/meta.json`, `${JSON.stringify(meta, null, 2)}\n`],
	];
}

/** Rewrite the TFCond snapshot from a SourceMod tf2.inc. */
function refreshTfCond(tf2inc: string) {
	const { version } = (
		JSON.parse(readFileSync(join(ROOT, "game/vendor/lock.json"), "utf8")) as {
			artifacts: { compiler: { version: string } };
		}
	).artifacts.compiler;
	const conditions = parseTfCondEnum(readFileSync(tf2inc, "utf8"));
	writeFileSync(
		join(ROOT, TFCOND_SNAPSHOT),
		renderTfCondSnapshot(conditions, [
			`SourceMod ${version} plugins/include/tf2.inc, enum TFCond (the compiler game/vendor/lock.json pins)`,
			"Written by: bun scripts/game/docs-gen-ids.ts --tfcond <sourcemod>/scripting/include/tf2.inc",
			"Read by scripts/game/docs-gen-ids.ts for the TF2 conditions page. Columns: id, names (current last), comment.",
		])
	);
	console.log(`wrote ${TFCOND_SNAPSHOT} (${conditions.length} conditions)`);
}

if (import.meta.main) {
	const at = process.argv.indexOf("--tfcond");
	const path = at === -1 ? undefined : process.argv[at + 1];
	if (path === undefined) {
		console.error(
			"usage: bun scripts/game/docs-gen-ids.ts --tfcond <tf2.inc> (the pages are written by bun run docs:gen)"
		);
		process.exit(2);
	}
	refreshTfCond(path);
}
