// The map file of a Workshop item, straight from Steam's content servers
// (titantf/titan#1489). TF2 Workshop maps can be had without an account: the
// job signs in as nobody, asks for the list of the item's files and reads the
// map piece by piece, in order, so no file has to fit in memory.
import { MAP_FILE_MAX_BYTES } from "@hype/contracts/staff-map-adds";

import { MapAddRefused } from "./errors";
import { STEAM_AGENT, type SteamName } from "./workshop";
import { openChunk, type SteamChunk } from "./workshop-chunk";

const TF2 = 440;
/** TF2's Workshop files are in the depot with the game's own number. */
const DEPOT = 440;
const SIGN_IN_MS = 30_000;
const CHUNK_MS = 60_000;
const CHUNK_TRIES = 4;
/** Pieces (about 1 MB each) on their way at once. */
const AT_ONCE = 4;

interface ContentServer {
	Host: string;
	https_support?: string;
	usetokenauth?: number | string;
	vhost?: string;
}
interface SteamFile {
	chunks: SteamChunk[];
	filename: string;
	sha_filename: string;
	size: number | string;
}

/** The parts of `steam-user` this uses; its types leave the last four out. */
interface SteamClient {
	getCDNAuthToken: (
		app: number,
		depot: number,
		host: string
	) => Promise<{ token: string }>;
	getContentServers: (app: number) => Promise<{ servers: ContentServer[] }>;
	getDepotDecryptionKey: (
		app: number,
		depot: number
	) => Promise<{ key: Buffer }>;
	getManifest: (
		app: number,
		depot: number,
		manifest: string,
		branch: string
	) => Promise<{ manifest: { files: SteamFile[] } }>;
	logOff: () => void;
	logOn: (details: { anonymous: true }) => void;
	on: (event: string, listener: (error: Error) => void) => void;
	once: (event: string, listener: () => void) => void;
}

async function signIn(): Promise<SteamClient> {
	// Loaded only here: it is big, and few runs of the API server need it.
	const { default: SteamUser } = await import("steam-user");
	const steam = new SteamUser({
		dataDirectory: null,
		enablePicsCache: false,
	}) as unknown as SteamClient;
	await new Promise<void>((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new Error("Steam did not answer. Try again in a moment.")),
			SIGN_IN_MS
		);
		const settle = (then: () => void) => {
			clearTimeout(timer);
			then();
		};
		// Stays on: an error nobody listens to would end the process.
		steam.on("error", (error) =>
			settle(() => reject(new Error(`Steam: ${error.message}`)))
		);
		steam.once("loggedOn", () => settle(resolve));
		steam.logOn({ anonymous: true });
	}).catch((error: unknown) => {
		steam.logOff();
		throw error;
	});
	return steam;
}

/** The map among an item's files: Steam may cut its name, also the ending. */
export function mapFileOf(files: readonly SteamFile[]): SteamFile {
	const full = files.filter(({ size }) => Number(size) > 0);
	const maps = full.filter(({ filename }) =>
		filename.toLowerCase().endsWith(".bsp")
	);
	const [file, second] = maps.length > 0 ? maps : full;
	if (!file) {
		throw new MapAddRefused("This Workshop item has no files.");
	}
	if (second) {
		throw new MapAddRefused(
			"This Workshop item has more than one file, so we cannot tell which one is the map."
		);
	}
	if (Number(file.size) > MAP_FILE_MAX_BYTES.bsp) {
		throw new MapAddRefused("This Workshop map is too big for our servers.");
	}
	return file;
}

/** `items` through `work`, a few at once, handed out in order. */
export async function* inOrder<T, R>(
	items: readonly T[],
	atOnce: number,
	work: (item: T) => Promise<R>
): AsyncGenerator<R> {
	const running: Promise<R>[] = [];
	let next = 0;
	const fill = () => {
		while (running.length < atOnce && next < items.length) {
			const job = work(items[next] as T);
			// One that fails while an earlier one is awaited is thrown later.
			job.catch(() => null);
			running.push(job);
			next += 1;
		}
	};
	fill();
	while (running.length > 0) {
		// biome-ignore lint/performance/noAwaitInLoops: handed out in order
		const result = await (running.shift() as Promise<R>);
		fill();
		yield result;
	}
}

async function chunkReader(steam: SteamClient) {
	const [{ servers }, { key }] = await Promise.all([
		steam.getContentServers(TF2),
		steam.getDepotDecryptionKey(TF2, DEPOT),
	]);
	let turn = 0;
	const readOnce = async (chunk: SteamChunk) => {
		const server = servers[turn % servers.length] as ContentServer;
		turn += 1;
		const scheme = server.https_support === "mandatory" ? "https" : "http";
		const token =
			Number(server.usetokenauth) === 1
				? (await steam.getCDNAuthToken(TF2, DEPOT, server.vhost ?? server.Host))
						.token
				: "";
		const res = await fetch(
			`${scheme}://${server.Host}/depot/${DEPOT}/chunk/${chunk.sha.toLowerCase()}${token}`,
			{
				headers: { "User-Agent": STEAM_AGENT },
				signal: AbortSignal.timeout(CHUNK_MS),
			}
		);
		if (!res.ok) {
			throw new Error(`Steam's content server answered ${res.status}.`);
		}
		return await openChunk(new Uint8Array(await res.arrayBuffer()), key, chunk);
	};
	return async (chunk: SteamChunk) => {
		for (let tries = 1; ; tries += 1) {
			try {
				// biome-ignore lint/performance/noAwaitInLoops: another server after a failure
				return await readOnce(chunk);
			} catch (error) {
				if (tries >= CHUNK_TRIES) {
					throw error;
				}
			}
		}
	};
}

export interface WorkshopFile extends SteamName {
	bytes: AsyncIterable<Uint8Array>;
	size: number;
}

const nameOf = (file: SteamFile): SteamName => ({
	name: file.filename,
	nameSha1: file.sha_filename,
});

/** Finds the item's map while `use` runs; signed out of Steam afterwards. */
async function withMapFile<T>(
	manifestId: string,
	use: (file: SteamFile, steam: SteamClient) => Promise<T>
): Promise<T> {
	const steam = await signIn();
	try {
		const { manifest } = await steam.getManifest(
			TF2,
			DEPOT,
			manifestId,
			"public"
		);
		return await use(mapFileOf(manifest.files), steam);
	} finally {
		steam.logOff();
	}
}

/** Reads the item's map while `use` runs. */
export const withWorkshopFile = <T>(
	manifestId: string,
	use: (file: WorkshopFile) => Promise<T>
): Promise<T> =>
	withMapFile(manifestId, async (file, steam) => {
		const chunks = file.chunks.toSorted(
			(a, b) => Number(a.offset) - Number(b.offset)
		);
		const read = await chunkReader(steam);
		return await use({
			...nameOf(file),
			bytes: inOrder(chunks, AT_ONCE, read),
			size: Number(file.size),
		});
	});

/** Only what the item's map file is called; nothing is downloaded. */
export const workshopFileName = (manifestId: string): Promise<SteamName> =>
	withMapFile(manifestId, (file) => Promise.resolve(nameOf(file)));
