// The form and the answers of the plugin upload routes (./plugin-uploads.ts,
// titantf/titan#1749). Types: @hype/contracts/staff-plugin-uploads.
import {
	PLUGIN_UPLOAD_MAX_FILES,
	PLUGIN_UPLOAD_PATH_MAX,
} from "@hype/contracts/plugin-upload-paths";
import { PLUGIN_UPLOAD_STATES } from "@hype/contracts/staff-plugin-uploads";
import { z } from "zod";

import { badRequest, objectId } from "../../../lib/http";
import { staffPlaceShape } from "../../../services/servers/format";
import type { SentFile } from "../../../services/servers/plugin-uploads/inspect";

export const targetsSchema = z.object({
	packIds: z.array(objectId).max(200),
	serverIds: z.array(objectId).max(500),
	templateIds: z.array(objectId).max(200),
});
export const revisionSchema = z.number().int().min(1);

const pluginResponse = z.object({
	author: z.string(),
	description: z.string(),
	file: z.string(),
	name: z.string(),
	version: z.string(),
});
const fileResponse = z.object({ path: z.string(), size: z.number().int() });
const count = z.number().int();

export const summaryResponse = z.object({
	author: z.string(),
	counts: z.record(z.enum(PLUGIN_UPLOAD_STATES), count),
	id: z.string(),
	name: z.string(),
	number: count,
	plugins: z.array(z.string()),
	removed: z.boolean(),
	revision: count,
	sponsored: z.boolean(),
	targets: z.object({
		packIds: z.array(z.string()),
		serverIds: z.array(z.string()),
		templateIds: z.array(z.string()),
	}),
	updatedAt: z.string(),
	version: z.string(),
});

// Six answers carry these two, so openapi.json holds each once, by its id.
const serverResponse = z
	.object({
		...staffPlaceShape,
		id: z.string(),
		message: z.string(),
		modeOnly: z.boolean(),
		runs: count.nullable(),
		seenAt: z.string().nullable(),
		state: z.enum(PLUGIN_UPLOAD_STATES),
		wants: count.nullable(),
		wentBack: z.boolean(),
	})
	.meta({ id: "PluginUploadServer" });
const versionResponse = z
	.object({
		at: z.string(),
		author: z.string(),
		files: z.array(fileResponse),
		name: z.string(),
		number: count,
		plugins: z.array(pluginResponse),
		version: z.string(),
	})
	.meta({ id: "PluginUploadVersion" });

export const detailResponse = summaryResponse.extend({
	servers: z.array(serverResponse),
	versions: z.array(versionResponse),
});

const choice = z.object({
	id: z.string(),
	name: z.string(),
	serverIds: z.array(z.string()),
});
export const listResponse = z.object({
	items: z.array(summaryResponse),
	options: z.object({
		packs: z.array(choice),
		servers: z.array(z.object({ ...staffPlaceShape, id: z.string() })),
		templates: z.array(choice),
	}),
});

export const checkResponse = z.object({
	author: z.string(),
	existing: z
		.object({
			id: z.string(),
			name: z.string(),
			number: count,
			revision: count,
			targets: targetsSchema,
			version: z.string(),
		})
		.nullable(),
	files: z.array(
		z.object({
			name: z.string(),
			path: z.string().nullable(),
			problem: z.string().nullable(),
			size: count,
			skipped: z.string().nullable(),
		})
	),
	kept: z.array(fileResponse),
	missing: z.array(
		z.object({
			kind: z.enum(["extension", "gamedata", "library", "phrases"]),
			name: z.string(),
			text: z.string(),
		})
	),
	name: z.string(),
	ok: z.boolean(),
	plugins: z.array(pluginResponse),
	problems: z.array(z.string()),
	replaces: z.array(z.string()),
	version: z.string(),
});

/** The form fields, for the docs. */
const checkFields = {
	files: z
		.string()
		.describe("The files (multipart/form-data, one part per file)"),
	keep: z
		.string()
		.optional()
		.describe(
			"`0` drops the current version's other files; else the new version keeps them"
		),
	paths: z
		.string()
		.optional()
		.describe(
			"JSON list with one path per file, in order (`set/gamedata/rocket.txt`); without it the file names count"
		),
};
export const checkForm = z.object(checkFields);
export const saveForm = z.object({
	...checkFields,
	seen: z
		.string()
		.optional()
		.describe(
			"JSON `{id, revision}` of the upload this is a new version of, from the check; left out for a new plugin"
		),
	targets: z.string().describe("JSON `{serverIds, templateIds, packIds}`"),
});

const pathsSchema = z
	.array(z.string().max(PLUGIN_UPLOAD_PATH_MAX * 4))
	.max(PLUGIN_UPLOAD_MAX_FILES * 2);
const seenSchema = z.object({ id: objectId, revision: revisionSchema });

type Form = Record<string, File | string | (File | string)[]>;

/** The JSON of a form field; undefined when it is none. */
function parsedField(raw: Form[string] | undefined): unknown {
	try {
		return JSON.parse(typeof raw === "string" ? raw : "");
	} catch {
		return undefined;
	}
}

function jsonField<T>(form: Form, name: string, schema: z.ZodType<T>): T {
	const parsed = schema.safeParse(parsedField(form[name]));
	if (!parsed.success) {
		throw badRequest(`The form field ${name} is not right`);
	}
	return parsed.data;
}

/** The files of the form, each with the path it was dropped with. */
export function filesOf(form: Form): Promise<SentFile[]> {
	const raw = form.files ?? [];
	const files = (Array.isArray(raw) ? raw : [raw]).filter(
		(file): file is File => file instanceof File
	);
	const paths =
		form.paths === undefined ? null : jsonField(form, "paths", pathsSchema);
	if (paths && paths.length !== files.length) {
		throw badRequest("The form needs one path per file");
	}
	return Promise.all(
		files.map(async (file, i) => ({
			bytes: new Uint8Array(await file.arrayBuffer()),
			name: paths?.[i] ?? file.name,
		}))
	);
}

export const keepOf = (form: Form) => form.keep !== "0";
export const targetsOf = (form: Form) =>
	jsonField(form, "targets", targetsSchema);
export const seenOf = (form: Form) =>
	form.seen === undefined ? null : jsonField(form, "seen", seenSchema);
