// What an uploaded plugin needs that a Titan server may lack
// (titantf/titan#1749). A warning before the save, never a refusal: SourceMod
// has the last word when it loads the plugin.
import { LOCKED_PHRASES } from "@hype/contracts/plugin-upload-locks";
import type { PluginUploadCheck } from "@hype/contracts/staff-plugin-uploads";

import type { Inspected } from "./inspect";

/** Extensions every Titan server has: SourceMod's own, ripext and tf2items. */
const EXTENSIONS = new Set([
	"bintools",
	"clientprefs",
	"dhooks",
	"game.tf2",
	"geoip",
	"regex",
	"rip",
	"sdkhooks",
	"sdktools",
	"tf2items",
	"topmenus",
	"updater",
	"webternet",
]);
const EXTENSION_TAIL_RE = /\.ext.*$/;
const PHRASES_PATH_RE = /^translations\/(?:.*\/)?([^/]+)\.txt$/;
const PHRASES_TAIL_RE = /\.phrases$/;

type Missing = PluginUploadCheck["missing"];

/** Rows by their name, once each. */
const unique = (rows: Missing): Missing => [
	...new Map(rows.map((row) => [`${row.kind} ${row.name}`, row])).values(),
];

type Need = Inspected["needs"][number];

/** Phrase files a plugin opens that neither the upload nor Titan has. */
const missingPhrases = (
	{ file, info }: Need,
	phrases: ReadonlySet<string>
): Missing =>
	info.phrases
		.filter(
			(name) =>
				!(
					phrases.has(name) ||
					LOCKED_PHRASES.has(name.replace(PHRASES_TAIL_RE, ""))
				)
		)
		.map((name) => ({
			kind: "phrases",
			name: `${name}.txt`,
			text: `${file} uses the text file ${name}.txt, which is not in this upload. Without it the plugin usually stops.`,
		}));

/** Extensions a plugin needs that a Titan server does not have. */
const missingExtensions = ({ file, info }: Need): Missing =>
	info.extensions
		.map((extension) => extension.replace(EXTENSION_TAIL_RE, ""))
		.filter((name) => !EXTENSIONS.has(name))
		.map((name) => ({
			kind: "extension",
			name,
			text: `${file} needs the SourceMod extension ${name}. Extensions cannot be uploaded: check that your servers have it.`,
		}));

/**
 * @param paths every file of the new version, kept ones too
 * @param running lowercase plugin files the servers reported as running
 */
export function missingOf(
	needs: Inspected["needs"],
	paths: readonly string[],
	running: ReadonlySet<string>
): Missing {
	const lower = paths.map((path) => path.toLowerCase());
	const own = new Set(lower);
	const phrases = new Set(
		lower.map((path) => PHRASES_PATH_RE.exec(path)?.[1] ?? "")
	);
	const hasGamedata = lower.some((path) => path.startsWith("gamedata/"));
	const out: Missing = [];
	for (const need of needs) {
		const { file, info } = need;
		out.push(...missingPhrases(need, phrases));
		if (info.usesGamedata && !hasGamedata) {
			out.push({
				kind: "gamedata",
				name: file,
				text: `${file} reads gamedata and this upload has none. Fine if it uses a file Titan or SourceMod already has.`,
			});
		}
		for (const library of info.libraries) {
			const wanted = library.file.toLowerCase();
			if (!(own.has(`plugins/${wanted}`) || running.has(wanted))) {
				out.push({
					kind: "library",
					name: library.name,
					text: `${file} needs the plugin ${library.file || library.name}. No server runs it and it is not in this upload.`,
				});
			}
		}
		out.push(...missingExtensions(need));
	}
	return unique(out);
}
