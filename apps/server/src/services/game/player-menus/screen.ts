// Makes a screen fit a TF2 menu (titantf/titan#1954): 32 visible characters a
// row, and at most 511 bytes for the title, the text, one page of rows and the
// Back, Next and Exit lines together. What is too long is cut, never sent.
import {
	PLAYER_MENU_ROWS_MAX,
	type PlayerMenuRow,
	type PlayerMenuScreen,
} from "@hype/game-contract";

import { stripGameMarkup } from "../players-chat/util";
import type { MenuRow, MenuScreen } from "./types";

/** TITAN_MENU_WIDTH of include/titan/menu.inc. */
export const MENU_WIDTH = 32;
const PAGE_ROWS = 7;
const MENU_BYTES = 505;
/** "8. Back", "9. Next", "0. Exit" and the empty line above them. */
const KEY_BYTES = 34;
/** "1. " and the line break; the plugin adds a "\n " for `gap`. */
const ROW_BYTES = 5;
const SITE_ROW = "Open on the website";
const WEBSITE = " (website)";
const TEXT_MAX = 450;
/** Stands where something is gone. */
const CUT = "..";
/** The empty lines around the text, which stand there also without one. */
const EMPTY_LINES = 3;

const bytes = (text: string) => Buffer.byteLength(text);

/** `text` cut to `width` characters, with ".." when something is gone. */
export function fitText(text: string, width: number): string {
	const letters = [...text];
	return letters.length > width
		? `${letters
				.slice(0, Math.max(0, width - 2))
				.join("")
				.trimEnd()}${CUT}`
		: text;
}

/** `text` cut to `max` bytes at a whole word. */
function fitBytes(text: string, max: number): string {
	if (bytes(text) <= max) {
		return text;
	}
	if (max <= CUT.length) {
		return "";
	}
	let out = "";
	let used = CUT.length;
	for (const letter of text) {
		used += bytes(letter);
		if (used > max) {
			break;
		}
		out += letter;
	}
	const space = out.lastIndexOf(" ");
	return `${(space > out.length / 2 ? out.slice(0, space) : out).trimEnd()}${CUT}`;
}

function fitRow(row: MenuRow): PlayerMenuRow {
	const text = stripGameMarkup(row.text);
	return {
		confirm: fitBytes(stripLines(row.confirm ?? ""), 220),
		gap: row.gap ?? false,
		id: row.id,
		kind: row.kind,
		off: row.off ?? row.kind === "info",
		text:
			row.kind === "site"
				? fitText(text, MENU_WIDTH - WEBSITE.length) + WEBSITE
				: fitText(text, MENU_WIDTH),
		yes: fitText(row.yes ?? "Confirm", MENU_WIDTH),
	};
}

/** Every line without colour codes; empty lines stay. */
const stripLines = (text: string) =>
	text
		.split("\n")
		.map((line) => stripGameMarkup(line, TEXT_MAX))
		.join("\n");

/** Bytes the longest rows take when they stand on one page. */
function rowBytes(rows: PlayerMenuRow[], site: boolean): number {
	return [
		...rows.map((row) => bytes(row.text) + ROW_BYTES + (row.gap ? 2 : 0)),
		...(site ? [SITE_ROW.length + ROW_BYTES] : []),
	]
		.sort((a, b) => b - a)
		.slice(0, PAGE_ROWS)
		.reduce((sum, size) => sum + size, 0);
}

/**
 * Rows of 32 letters fit a page, but letters outside English take two to four
 * bytes each. When a page would be too long, each row gets its share of it.
 */
function fitPage(rows: PlayerMenuRow[], site: boolean, room: number) {
	if (rowBytes(rows, site) <= room) {
		return rows;
	}
	const share = Math.floor(room / PAGE_ROWS) - ROW_BYTES;
	return rows.map((row) => {
		const end = row.kind === "site" ? WEBSITE : "";
		const text = end ? row.text.slice(0, -end.length) : row.text;
		const max = share - (row.gap ? 2 : 0) - end.length;
		return { ...row, text: fitBytes(text, max) + end };
	});
}

/** The text parts that are there, with an empty line between them. */
const joinParts = (parts: string[] = []) =>
	parts
		.map((part) => stripLines(part).trim())
		.filter(Boolean)
		.join("\n\n");

export function fitScreen(screen: MenuScreen, asked: string): PlayerMenuScreen {
	const title = fitText(stripGameMarkup(screen.title), 48);
	const site = screen.site ?? "";
	const page = MENU_BYTES - KEY_BYTES - bytes(title);
	const rows = fitPage(
		screen.rows.slice(0, PLAYER_MENU_ROWS_MAX).map(fitRow),
		site !== "",
		page - EMPTY_LINES
	);
	const room = page - rowBytes(rows, site !== "");
	const text = joinParts(screen.text);
	// The plugin turns every empty line into " ".
	const spacers = text.split("\n\n").length + 2;
	return {
		page: screen.page ?? asked,
		rows,
		site,
		text: fitBytes(text, Math.min(TEXT_MAX, Math.max(0, room - spacers))),
		title,
	};
}
