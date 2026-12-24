// The launcher's release notes (apps/desktop/release-notes, one file per
// version, written for every release) as the docs page "Titan Launcher
// releases" lists them. Nobody edits that page for a release.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface LauncherNote {
	/** Under this line, in the few notes that have a second level. */
	details: string[];
	text: string;
}

export interface LauncherNotes {
	notes: LauncherNote[];
	version: string;
}

const NOTES_FILE = /^(\d+\.\d+\.\d+)\.md$/;
const NOTE_LINE = /^(\s*)- (.+)$/;

/** The bullets of one release note; its heading only repeats the version. */
export function parseNotes(markdown: string): LauncherNote[] {
	const notes: LauncherNote[] = [];
	for (const line of markdown.split("\n")) {
		const [, indent = "", text] = NOTE_LINE.exec(line.trimEnd()) ?? [];
		if (!text) {
			continue;
		}
		const parent = notes.at(-1);
		if (indent && parent) {
			parent.details.push(text);
		} else {
			notes.push({ details: [], text });
		}
	}
	return notes;
}

const linesOf = ({ notes }: LauncherNotes): string[] =>
	notes.flatMap((note) => [note.text, ...note.details]);

/**
 * Newest first. A version whose every line is in the next one too was
 * replaced before most players had it, so only the later one is listed.
 */
export function listReleases(releases: LauncherNotes[]): LauncherNotes[] {
	const newestFirst = [...releases].sort((a, b) =>
		b.version.localeCompare(a.version, "en", { numeric: true })
	);
	return newestFirst.filter((release, index) => {
		const newer = newestFirst[index - 1];
		if (!newer) {
			return true;
		}
		const later = new Set(linesOf(newer));
		return !linesOf(release).every((line) => later.has(line));
	});
}

/**
 * The docs app reads them while `next build` renders the page. The site
 * (apps/web, which uses this file too) draws its docs per visit, so its image
 * brings the folder along (apps/web/Dockerfile). The comment keeps the bundler
 * from packing the whole repository for a path it cannot follow.
 */
export function launcherReleases(): LauncherNotes[] {
	const folder = join(
		/* turbopackIgnore: true */ process.cwd(),
		"../desktop/release-notes"
	);
	const releases: LauncherNotes[] = [];
	for (const file of readdirSync(folder)) {
		const version = NOTES_FILE.exec(file)?.[1];
		if (version) {
			const markdown = readFileSync(join(folder, file), "utf8");
			releases.push({ notes: parseNotes(markdown), version });
		}
	}
	return listReleases(releases);
}
