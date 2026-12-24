// The convars the plugins create, read from source.
import { basename } from "node:path";

import { lineOf, literal, pluginSources, readArgs } from "./docs-gen-source";
import { listedPlugins } from "./plugin-deps";

/* --------------------------------- convars -------------------------------- */

export interface Convar {
	configFile: string | null;
	default: string;
	description: string;
	max: string | null;
	min: string | null;
	name: string;
	plugin: string;
	protected: boolean;
	source: string;
}

const CONVAR_RE = /\bCreateConVar\s*\(/gu;
const DEFINE_STRING_RE =
	/^\s*#define\s+(?<name>\w+)\s+(?<value>"(?:[^"\\]|\\.)*")/gmu;
const AUTOEXEC_RE = /\bAutoExecConfig\s*\(\s*true\s*,\s*"(?<config>[^"]+)"/u;
const FLOAT_TRAILING_RE = /\.0$/u;

const bound = (has: string | undefined, value: string | undefined) =>
	has?.trim() === "true" ? (value ?? "").replace(FLOAT_TRAILING_RE, "") : null;

export function pluginConvars(pluginSource: string): Convar[] {
	const plugin = basename(pluginSource, ".sp");
	const files = pluginSources(pluginSource);
	const defines = new Map<string, string>();
	let configFile: string | null = null;
	for (const file of files) {
		for (const m of file.code.matchAll(DEFINE_STRING_RE)) {
			defines.set(m[1] ?? "", literal(m[2]) ?? "");
		}
		const auto = AUTOEXEC_RE.exec(file.code);
		if (auto?.[1]) {
			configFile = `cfg/sourcemod/${auto[1]}.cfg`;
		}
	}
	const out: Convar[] = [];
	for (const file of files) {
		for (const call of file.code.matchAll(CONVAR_RE)) {
			const index = (call.index ?? 0) + call[0].length;
			const where = `${file.rel}:${lineOf(file.code, index)}`;
			const { args } = readArgs(file.code, index);
			const name = literal(args[0]);
			const value = literal(args[1]) ?? defines.get(args[1] ?? "");
			if (name === null || value === undefined) {
				throw new Error(`${where}: CreateConVar arguments are not literal`);
			}
			out.push({
				configFile,
				default: value,
				description: literal(args[2]) ?? "",
				max: bound(args[6], args[7]),
				min: bound(args[4], args[5]),
				name,
				plugin,
				protected: (args[3] ?? "").includes("FCVAR_PROTECTED"),
				source: where,
			});
		}
	}
	return out;
}

export const allConvars = () => listedPlugins().flatMap(pluginConvars);

/** A server-own plugin (setup.sh builds it), for CONVARS.md only. */
export const serverConvars = () =>
	pluginConvars("../../../../server/plugins/brofist.sp");
