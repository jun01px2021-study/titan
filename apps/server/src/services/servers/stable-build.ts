// The published build (Admin → Servers → Builds, and the `version` the game
// servers compare their own build with) follows the plugins-stable release on
// GitHub (titantf/titan#952). plugin-release.yml moves plugins-stable to each
// build it promotes and every server's plugin pull installs that release, so
// its manifest.json names the build the servers run: its version (numbered by
// game/scripts/release_version.py, #1414) and its commit.
// A rollback (promote of an older release) is followed too. The repository is
// public: no token. A failed read changes nothing; the next run tries again.
// The job runs every 5 minutes and once when the API starts, so each plugin
// release and each backend deploy writes the build; nothing else can set the
// version numbers (the admin panel and the CI hook only mark it required).
import { getGameVersion, setGameVersion } from "./game";

export const STABLE_MANIFEST_URL =
	"https://github.com/titantf/titan/releases/download/plugins-stable/manifest.json";
const FETCH_TIMEOUT_MS = 15_000;
const VERSION_RE = /^(\d{1,6})\.(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const TAG_RE = /^plugins-v[0-9.]{1,40}$/;

export interface StableBuild {
	build: number;
	commit: string;
	major: number;
	minor: number;
	revision: number;
	tag: string;
	version: string;
}

/** The build a plugins-stable manifest.json names, or null when it is not one. */
export function parseStableManifest(body: unknown): StableBuild | null {
	if (!body || typeof body !== "object") {
		return null;
	}
	const { commit, repo, tag, version } = body as Record<string, unknown>;
	if (
		repo !== "titantf/titan" ||
		typeof version !== "string" ||
		typeof commit !== "string" ||
		typeof tag !== "string"
	) {
		return null;
	}
	const parts = VERSION_RE.exec(version);
	const sha = commit.toLowerCase();
	if (!(parts && COMMIT_RE.test(sha) && TAG_RE.test(tag))) {
		return null;
	}
	const [major, minor, revision, build] = parts.slice(1).map(Number);
	return {
		build: build ?? 0,
		commit: sha,
		major: major ?? 0,
		minor: minor ?? 0,
		revision: revision ?? 0,
		tag,
		version,
	};
}

export type StableSyncResult =
	| { changed: false; reason?: string; version?: string }
	| { changed: true; from: string; to: string };

/** Sets the published build to the plugins-stable one when they differ. */
export async function syncPublishedBuild(
	options: { fetch?: typeof fetch; signal?: AbortSignal } = {}
): Promise<StableSyncResult> {
	const doFetch = options.fetch ?? fetch;
	const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	let body: unknown;
	try {
		const res = await doFetch(STABLE_MANIFEST_URL, {
			headers: { accept: "application/octet-stream, application/json" },
			redirect: "follow",
			signal: options.signal
				? AbortSignal.any([options.signal, timeout])
				: timeout,
		});
		if (!res.ok) {
			return { changed: false, reason: `manifest answered ${res.status}` };
		}
		body = JSON.parse(await res.text());
	} catch (error) {
		return {
			changed: false,
			reason: `manifest not read: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
	const stable = parseStableManifest(body);
	if (!stable) {
		throw new Error("plugins-stable manifest.json names no build");
	}
	const current = await getGameVersion();
	const next = publishedBuildUpdate(current, stable);
	if (!next) {
		return { changed: false, version: current.version };
	}
	await setGameVersion(next);
	return { changed: true, from: current.version, to: stable.version };
}

type StoredBuild = Pick<
	Awaited<ReturnType<typeof getGameVersion>>,
	"buildName" | "commit" | "required" | "version"
>;

/**
 * What the stored published build becomes for this plugins-stable build, or
 * null when it already is that build. Whatever was stored before (the legacy
 * 2.1.100.1696, a hand edit, an older release) gives way to the release
 * (titantf/titan#1044). A new build is never a required one: servers take it
 * at the next map change (an empty one at once), as for every plugin release;
 * staff can still mark the build they are on as required.
 */
export function publishedBuildUpdate(
	current: StoredBuild,
	stable: StableBuild
) {
	if (
		current.version === stable.version &&
		current.commit.toLowerCase() === stable.commit &&
		current.buildName === stable.tag
	) {
		return null;
	}
	return {
		build: stable.build,
		buildName: stable.tag,
		commit: stable.commit,
		major: stable.major,
		minor: stable.minor,
		required: current.version === stable.version ? current.required : false,
		revision: stable.revision,
	};
}

/**
 * Staff's only change to the published build: whether servers must take it at
 * once (`required`). The build itself (numbers, tag, commit) is the
 * plugins-stable one and is never typed in (titantf/titan#1044).
 */
export async function setPublishedBuildRequired(
	required: boolean,
	updatedBy?: string | null
) {
	const current = await getGameVersion();
	return setGameVersion(
		{
			build: current.build,
			buildName: current.buildName,
			commit: current.commit,
			major: current.major,
			minor: current.minor,
			required,
			revision: current.revision,
		},
		updatedBy
	);
}
