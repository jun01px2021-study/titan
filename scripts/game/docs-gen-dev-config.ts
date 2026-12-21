/**
 * Developer config reference (titantf/titan#1258): one page per plugin
 * section under apps/fumadocs/content/docs/developer/config with every
 * `CreateConVar` of the plugins in game/plugins.txt (default, range,
 * description), the plugin's AutoExecConfig file and the config and data
 * files it opens with `BuildPath(Path_SM, …)`. docs-gen.ts writes the pages
 * and drift-checks them (`bun run docs:gen --check`).
 */
import {
	type Convar,
	literal,
	pluginSources,
	readArgs,
	type SourceFile,
} from "./docs-gen";
import {
	byPlugin,
	bySection,
	code,
	DEV_URL,
	folderFiles,
	type Page,
	slugOf,
	sourceLink,
	table,
	text,
} from "./docs-gen-dev-mdx";
import { listedPlugins } from "./plugin-deps";

const GENERATOR = "docs-gen-dev-config.ts";
const FOLDER = "config";
const SP_EXT_RE = /\.sp$/u;
const BUILD_PATH_RE = /\bBuildPath\s*\(/gu;
const DEFINE_STRING_RE =
	/^\s*#define\s+(?<name>\w+)\s+(?<value>"(?:[^"\\]|\\.)*")/gmu;
const DEFINE_NUMBER_RE =
	/^\s*#define\s+(?<name>\w+)\s+(?<value>-?\d+(?:\.\d+)?)\s*$/gmu;
const FORMAT_RE = /%[-\d.]*[dfis]/gu;
const DATA_PATH_RE = /^(?:configs|data)\//u;
const FLOAT_CALL_RE = /\bfloat\s*\((?<inner>[^()]*)\)/gu;
const NAME_RE = /\b[A-Za-z_]\w*\b/gu;
const NUMBER_RE = /^-?\d+(?:\.\d+)?$/u;
const SUM_RE =
	/^(?<a>-?\d+(?:\.\d+)?)\s*(?<op>[-+*/])\s*(?<b>-?\d+(?:\.\d+)?)$/u;
const TRAILING_ZERO_RE = /\.0+$/u;

/** A file under addons/sourcemod a plugin opens. */
interface DataFile {
	path: string;
	source: string;
}

/** What docs-gen knows of one plugin's configuration. */
interface PluginConfig {
	configFile: string | null;
	convars: Convar[];
	dataFiles: DataFile[];
	/** Numeric #defines of the plugin, for bounds like `float(MAX_X)`. */
	numbers: Map<string, string>;
	plugin: string;
}

const lineOf = (src: string, index: number) =>
	src.slice(0, index).split("\n").length;

/** The string and numeric #defines of a plugin's sources. */
function definesOf(files: SourceFile[]) {
	const strings = new Map<string, string>();
	const numbers = new Map<string, string>();
	for (const file of files) {
		for (const m of file.code.matchAll(DEFINE_STRING_RE)) {
			strings.set(m.groups?.name ?? "", literal(m.groups?.value) ?? "");
		}
		for (const m of file.code.matchAll(DEFINE_NUMBER_RE)) {
			numbers.set(m.groups?.name ?? "", m.groups?.value ?? "");
		}
	}
	return { numbers, strings };
}

/**
 * The `configs/` and `data/` paths of `BuildPath(Path_SM, …)` calls. A
 * format argument that is not a literal or a string #define is `*`.
 */
function dataFilesOf(
	files: SourceFile[],
	defines: Map<string, string>
): DataFile[] {
	const value = (arg: string | undefined) =>
		literal(arg) ?? defines.get((arg ?? "").trim()) ?? null;
	const found = new Map<string, DataFile>();
	for (const file of files) {
		for (const call of file.code.matchAll(BUILD_PATH_RE)) {
			const at = (call.index ?? 0) + call[0].length;
			const { args } = readArgs(file.code, at);
			const [kind = "", , , format, ...rest] = args;
			const pattern = value(format);
			if (kind.trim() !== "Path_SM" || pattern === null) {
				continue;
			}
			let next = 0;
			const path = pattern.replace(FORMAT_RE, () => {
				const arg = value(rest[next]);
				next += 1;
				return arg ?? "*";
			});
			if (DATA_PATH_RE.test(path) && !found.has(path)) {
				found.set(path, {
					path,
					source: `${file.rel}:${lineOf(file.code, at)}`,
				});
			}
		}
	}
	return [...found.values()];
}

function arithmetic(a: number, op: string, b: number): number {
	if (op === "+") {
		return a + b;
	}
	if (op === "-") {
		return a - b;
	}
	return op === "*" ? a * b : a / b;
}

/**
 * A bound as a number: the plugin's numeric #defines filled in, `float()`
 * dropped and one `a op b` worked out. Anything else stays the expression.
 */
function boundValue(expr: string, numbers: Map<string, string>): string {
	const filled = expr
		.replace(FLOAT_CALL_RE, "$<inner>")
		.replace(NAME_RE, (name) => numbers.get(name) ?? name)
		.trim();
	if (NUMBER_RE.test(filled)) {
		return filled.replace(TRAILING_ZERO_RE, "");
	}
	const sum = SUM_RE.exec(filled)?.groups;
	if (sum) {
		const n = arithmetic(Number(sum.a), sum.op ?? "", Number(sum.b));
		return String(n);
	}
	return code(expr);
}

/** Range cell: the convar's bounds, or "any". */
function range(v: Convar, numbers: Map<string, string>): string {
	const min = v.min === null ? null : boundValue(v.min, numbers);
	const max = v.max === null ? null : boundValue(v.max, numbers);
	if (min !== null && max !== null) {
		return `${min} to ${max}`;
	}
	if (min !== null) {
		return `at least ${min}`;
	}
	return max === null ? "any" : `at most ${max}`;
}

function convarRow(v: Convar, numbers: Map<string, string>): string[] {
	const desc = v.description ? `${text(v.description)} ` : "";
	const hidden = v.protected
		? "Protected: the value is hidden from clients. "
		: "";
	return [
		code(v.name),
		v.default === "" ? '`""`' : code(v.default),
		range(v, numbers),
		`${desc}${hidden}${sourceLink(v.source)}`,
	];
}

/** Where the plugin's convars are set: its AutoExecConfig file or server.cfg. */
function configLine(p: PluginConfig): string {
	if (p.configFile) {
		return `Config file: ${code(p.configFile)}, written with the defaults on the plugin's first start (\`AutoExecConfig\`) and run after \`server.cfg\`: set these convars there.`;
	}
	return "No config file: set these convars in `server.cfg`.";
}

function pluginBlock(p: PluginConfig): string[] {
	const out = [`## ${p.plugin}`];
	if (p.dataFiles.length > 0) {
		const list = p.dataFiles
			.map((f) => `- ${code(f.path)} (${sourceLink(f.source)})`)
			.join("\n");
		out.push(
			`Files under \`addons/sourcemod\` it builds a path to (\`BuildPath\`; \`*\` is filled in at run time):\n\n${list}`
		);
	}
	if (p.convars.length > 0) {
		out.push(
			configLine(p),
			table(
				`${p.plugin} convars`,
				["Convar", "Default", "Range", "Description"],
				p.convars.map((v) => convarRow(v, p.numbers))
			)
		);
	}
	return out;
}

function sectionPage(section: string, plugins: PluginConfig[]): Page {
	const count = plugins.reduce((n, p) => n + p.convars.length, 0);
	return {
		body: [
			`Configuration of ${plugins.map((p) => code(p.plugin)).join(", ")}: ${count} convars. Overview: [Config](${DEV_URL}/${FOLDER}).`,
			...plugins.flatMap(pluginBlock),
		],
		description: `The convars, config file and data files of the ${section} plugins.`,
		slug: slugOf(section),
		title: section,
	};
}

function configCell(p: PluginConfig): string {
	if (p.convars.length === 0) {
		return "";
	}
	return p.configFile ? code(p.configFile) : "`server.cfg`";
}

function indexPage(
	plugins: PluginConfig[],
	sections: Map<string, PluginConfig[]>
): Page {
	const convars = plugins.reduce((n, p) => n + p.convars.length, 0);
	return {
		body: [
			`Every convar of the titan.tf server plugins (${convars} in ${plugins.length} plugins) and the files they use, generated from the plugin code (\`CreateConVar\`, \`AutoExecConfig\`, \`BuildPath\`). SourceMod runs a plugin's config file **after** \`server.cfg\`, so a convar of a plugin with a config file is set in that file. Every URL convar defaults to production (\`https://titan.tf\`): a staging or test server overrides them all.`,
			table(
				"config plugins",
				["Plugin", "Section", "Set in", "Convars", "Data files"],
				[...sections].flatMap(([section, list]) =>
					list.map((p) => [
						code(p.plugin),
						`[${text(section)}](${DEV_URL}/${FOLDER}/${slugOf(section)})`,
						configCell(p),
						String(p.convars.length),
						String(p.dataFiles.length),
					])
				)
			),
		],
		description:
			"Every convar of the titan.tf plugins with its default, range and description, plus their config and data files.",
		slug: "index",
		title: "Config",
	};
}

/** The config reference files ([repo path, content]) for docs-gen.ts. */
export function devConfigPages(convars: Convar[]): [string, string][] {
	const byName = byPlugin(convars);
	const plugins: PluginConfig[] = listedPlugins()
		.map((source) => source.replace(SP_EXT_RE, ""))
		.map((plugin) => {
			const own = byName.get(plugin) ?? [];
			const files = pluginSources(`${plugin}.sp`);
			const { numbers, strings } = definesOf(files);
			return {
				configFile: own[0]?.configFile ?? null,
				convars: own,
				dataFiles: dataFilesOf(files, strings),
				numbers,
				plugin,
			};
		})
		.filter((p) => p.convars.length > 0 || p.dataFiles.length > 0);
	const sections = bySection(plugins);
	const pages = [
		indexPage(plugins, sections),
		...[...sections].map(([section, list]) => sectionPage(section, list)),
	];
	if (new Set(pages.map((p) => p.slug)).size !== pages.length) {
		throw new Error(
			`docs-gen-dev: two config sections share a page name (${[...sections.keys()].join(", ")})`
		);
	}
	return folderFiles(FOLDER, "Config", pages, GENERATOR);
}
