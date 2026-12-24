/**
 * The command names behind a registration whose first argument is no string
 * literal: names kept in a table of the plugin (docs-gen.ts reads the rest).
 */
import { ITEM_TYPE_COMMANDS } from "../../packages/contracts/src/item-type-menu";
import { itemTypeName } from "../../packages/contracts/src/item-type-names";
import { SHOP_ITEM_CATEGORIES } from "../../packages/contracts/src/shop-categories";
import {
	literal,
	literalsOf,
	readArgs,
	type SourceFile,
} from "./docs-gen-source";

/** Top-level `{ … }` groups of an initializer body (without the outer braces). */
function braceGroups(body: string): string[] {
	const groups: string[] = [];
	let depth = 0;
	let start = -1;
	let i = 0;
	while (i < body.length) {
		const c = body[i];
		if (c === '"') {
			let j = i + 1;
			while (j < body.length && body[j] !== '"') {
				j += body[j] === "\\" ? 2 : 1;
			}
			i = j + 1;
			continue;
		}
		if (c === "{") {
			if (depth === 0) {
				start = i + 1;
			}
			depth += 1;
		} else if (c === "}") {
			depth -= 1;
			if (depth === 0) {
				groups.push(body.slice(start, i));
			}
		}
		i += 1;
	}
	return groups;
}

/** Initializer body of `ident[]…[] = { … }` declared in the file. */
function arrayInitializer(code: string, ident: string): string | null {
	const decl = new RegExp(`\\b${ident}\\s*(?:\\[[^\\]]*\\]\\s*)+=\\s*\\{`, "u");
	const m = decl.exec(code);
	if (!m) {
		return null;
	}
	const open = m.index + m[0].length;
	const { args, end } = readArgs(code, open);
	return args.length > 0 ? code.slice(open, end - 1) : null;
}

interface Registration {
	help: string;
	names: string[];
	/** Distinguishes commands that share a callback and help text. */
	subkey: string;
}

/**
 * titan-items registers the backpack commands of newer item types from the
 * API's list (#234), which has them from ITEM_TYPE_COMMANDS: here those that
 * the plugin's own table does not have.
 */
function apiTypeCommands(file: SourceFile, help: string): Registration[] {
	const table = arrayInitializer(file.code, "g_TypeCommands");
	const own = new Set(braceGroups(table ?? "").map((g) => literalsOf(g)[0]));
	return SHOP_ITEM_CATEGORIES.map((type) => ({
		help: `${help}: ${itemTypeName(type)}`,
		names: (ITEM_TYPE_COMMANDS[type] ?? [])
			.map((command) => `sm_${command}`)
			.filter((command) => !own.has(command)),
		subkey: itemTypeName(type),
	})).filter((registration) => registration.names.length > 0);
}

const INDEXED_RE =
	/^(?<name>\w+)\s*\[\s*\w+\s*\](?<zeroSubscript>\s*\[\s*0\s*\])?$/u;

/**
 * Names behind a non-literal first argument. Handles `arr[i]` / `arr[i][0]`
 * over a string-array initializer of the same file, and the table-driven
 * registrations (titan-server/links.sp, titan-players/pages.sp and player_menus.sp).
 */
export function resolveNames(
	file: SourceFile,
	nameArg: string,
	helpArg: string | undefined,
	where: string
): Registration[] {
	const name = literal(nameArg);
	if (name !== null) {
		return [{ help: literal(helpArg) ?? "", names: [name], subkey: "" }];
	}
	if (nameArg === "alias" && file.rel === "titan-items/categories.sp") {
		return apiTypeCommands(file, literal(helpArg) ?? "");
	}
	const m = INDEXED_RE.exec(nameArg);
	if (m?.[1] === "names" && file.rel === "titan-server/links.sp") {
		const body = arrayInitializer(file.code, "g_Links");
		return braceGroups(body ?? "").map((group) => {
			const [, commands = "", help = ""] = literalsOf(group);
			return { help, names: commands.split(" ").filter(Boolean), subkey: help };
		});
	}
	if (m?.[1] === "names" && file.rel === "titan-players/pages.sp") {
		const body = arrayInitializer(file.code, "g_SitePages");
		return braceGroups(body ?? "")
			.map((group) => literalsOf(group))
			.filter(([commands]) => commands)
			.map(([commands = "", path = "", , help = ""]) => ({
				help,
				names: commands.split(" "),
				subkey: path,
			}));
	}
	if (m?.[1] === "names" && file.rel === "titan-players/player_menus.sp") {
		const body = arrayInitializer(file.code, "g_PlayerMenus");
		return braceGroups(body ?? "")
			.map((group) => literalsOf(group))
			.map(([commands = "", menu = "", , help = ""]) => ({
				help,
				names: commands.split(" "),
				subkey: menu,
			}));
	}
	if (m?.[1]) {
		const body = arrayInitializer(file.code, m[1]);
		if (body !== null) {
			const help = literal(helpArg) ?? "";
			if (m[2]) {
				// `arr[i][0]`: one command per row, the row's second string names it.
				return braceGroups(body).map((group) => {
					const [cmd = "", label = ""] = literalsOf(group);
					return {
						help: label ? `${help}: ${label}` : help,
						names: [cmd],
						subkey: label,
					};
				});
			}
			return [{ help, names: literalsOf(body), subkey: "" }];
		}
	}
	throw new Error(
		`${where}: cannot resolve the command name "${nameArg}" (teach scripts/game/docs-gen-names.ts this pattern)`
	);
}
