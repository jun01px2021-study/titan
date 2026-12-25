// What Steam says about one Workshop item, before a map is taken from it
// (titantf/titan#1489). Steam's public interface: no key, and nothing about
// the staff member is sent.
import {
	mapNameProblem,
	type WorkshopMap,
} from "@hype/contracts/staff-map-adds";
import { z } from "zod";

import { MapAddRefused } from "./errors";

const DETAILS_URL =
	"https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/";
export const STEAM_AGENT = "titan-map-adds/1.0 (+https://titan.tf)";
const TIMEOUT_MS = 15_000;
const TF2 = 440;
const FOUND = 1;
/** A game mode, `_` and a name: how TF2 maps are called. */
const MAP_NAME_RE =
	/(?:^|[^a-z0-9_])((?:achievement|arena|cp|ctf|dm|dr|jump|koth|mge|mvm|pass|pd|pl|plr|rd|sd|surf|tc|tow|tr|trade|vsh|zi|zs)_[a-z0-9_]+)/u;

const detailsSchema = z.object({
	response: z.object({
		publishedfiledetails: z
			.array(
				z.object({
					consumer_app_id: z.number().optional(),
					file_size: z.coerce.number().optional(),
					filename: z.string().optional(),
					hcontent_file: z.string().optional(),
					preview_url: z.string().optional(),
					result: z.number(),
					title: z.string().optional(),
				})
			)
			.default([]),
	}),
});

export interface WorkshopItem extends WorkshopMap {
	/** Steam's id of the files as they are now. */
	manifestId: string;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** The map name an item's title has in it, else "". */
export function mapNameIn(title: string): string {
	const name = MAP_NAME_RE.exec(title.toLowerCase())?.[1] ?? "";
	return name && !mapNameProblem(name) ? name : "";
}

const BSP = ".bsp";
const FOLDER_RE = /^.*[\\/]/u;

/** A file's name without its folder, as FastDL has it: in lower case. */
const plainName = (filename: string): string =>
	filename.replace(FOLDER_RE, "").toLowerCase();

/** The map name of Steam's file, else "": Steam may have cut it. */
export function mapNameOfFile(filename: string): string {
	const name = plainName(filename);
	const map = name.endsWith(BSP) ? name.slice(0, -BSP.length) : "";
	return map && !mapNameProblem(map) ? map : "";
}

/**
 * Whether Steam's file is `map`. A title often leaves out the version, and a
 * map under another name than it was built with loses its reflections.
 */
export function isFileOfMap(filename: string, map: string): boolean {
	const name = plainName(filename);
	const file = `${map}${BSP}`;
	return name.endsWith(BSP) ? name === file : file.startsWith(name);
}

/** The item, or a `MapAddRefused` that says why it is not a map we can take. */
export async function workshopItem(
	id: string,
	send: FetchLike = fetch
): Promise<WorkshopItem> {
	const res = await send(DETAILS_URL, {
		body: new URLSearchParams({ itemcount: "1", "publishedfileids[0]": id }),
		headers: { "User-Agent": STEAM_AGENT },
		method: "POST",
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		throw new Error(`Steam answered ${res.status}. Try again in a moment.`);
	}
	const parsed = detailsSchema.safeParse(await res.json());
	if (!parsed.success) {
		throw new Error("Steam sent an answer we cannot read. Try again later.");
	}
	const [item] = parsed.data.response.publishedfiledetails;
	if (item?.result !== FOUND) {
		throw new MapAddRefused(
			"Steam has no public Workshop item with this number."
		);
	}
	if (item.consumer_app_id !== TF2) {
		throw new MapAddRefused("This Workshop item is not for Team Fortress 2.");
	}
	const manifestId = item.hcontent_file ?? "";
	// Hats and weapons have no files of this kind; a guide has its picture.
	if (manifestId === "" || manifestId === "0" || item.filename) {
		throw new MapAddRefused("This Workshop item is not a map.");
	}
	const title = (item.title ?? "").trim().slice(0, 200);
	const picture = item.preview_url ?? "";
	return {
		id,
		manifestId,
		map: mapNameIn(title),
		pictureUrl: picture.startsWith("https://") ? picture : "",
		size: item.file_size ?? 0,
		title,
	};
}
