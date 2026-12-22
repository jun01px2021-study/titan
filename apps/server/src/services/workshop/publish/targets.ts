// Where an accepted sound is published (#679): the FastDL bucket game
// servers send players to, and the bucket behind the launcher's downloads.
// Each is one setting; without it the step waits and says its name.
import { ENV } from "../../../env.server";
import {
	type CreateOnlyBucket,
	createOnlyBucket,
	parseBucketUrl,
} from "../../../lib/create-only-bucket";
import { compressBz2, encodeMp3 } from "./encode";

type Bytes = Uint8Array<ArrayBuffer>;

/** The launcher pack every player has; accepted items go into it. */
export const LAUNCHER_PACK = "core";
const FASTDL_PUBLIC = "https://zeus.titan.tf";
const SITE_REFERER = "https://titan.tf/";
const CHECK_TIMEOUT_MS = 15_000;

const SETTING = {
	fastdl: "WORKSHOP_FASTDL_BUCKET_URL",
	launcher: "WORKSHOP_LAUNCHER_BUCKET_URL",
} as const;
const STORE = {
	fastdl: "FastDL",
	launcher: "the launcher's downloads",
} as const;
export type PublishStore = keyof typeof SETTING;

/** Something outside the job is missing: tried again by itself. */
export class PublishWait extends Error {
	override name = "PublishWait";
}

/** Trying again changes nothing until staff fix it. */
export class PublishRefused extends Error {
	override name = "PublishRefused";
}

export interface PublishTargets {
	compress: (bytes: Bytes) => Promise<Bytes>;
	encode: (wav: Bytes) => Promise<Bytes>;
	/** Null: its setting is empty. */
	fastdl: () => CreateOnlyBucket | null;
	launcher: () => CreateOnlyBucket | null;
	/** Whether players get the file at this address. */
	served: (url: string) => Promise<boolean>;
}

function bucketFromEnv(store: PublishStore): CreateOnlyBucket | null {
	const name = SETTING[store];
	const config = parseBucketUrl(name, ENV[name]);
	return config ? createOnlyBucket(config) : null;
}

async function served(url: string): Promise<boolean> {
	try {
		const res = await fetch(url, {
			headers: { Referer: SITE_REFERER },
			method: "HEAD",
			signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
		});
		return res.ok;
	} catch {
		return false;
	}
}

let targets: PublishTargets = {
	compress: compressBz2,
	encode: encodeMp3,
	fastdl: () => bucketFromEnv("fastdl"),
	launcher: () => bucketFromEnv("launcher"),
	served,
};

export const publishTargets = (): PublishTargets => targets;

/** Swap the targets (tests: memory). Returns the previous ones. */
export function setPublishTargets(next: PublishTargets): PublishTargets {
	const previous = targets;
	targets = next;
	return previous;
}

/** The bucket, or a wait that names the setting it needs. */
export function bucketFor(store: PublishStore): CreateOnlyBucket {
	const bucket = targets[store]();
	if (!bucket) {
		throw new PublishWait(
			`The API server has no ${SETTING[store]} setting, so ${STORE[store]} cannot be changed. This goes on by itself once it is set.`
		);
	}
	return bucket;
}

/** FastDL keeps each file bzip2-compressed under its path in tf/. */
export const fastdlKey = (path: string): string => `tf/${path}.bz2`;
export const fastdlUrl = (path: string): string =>
	`${FASTDL_PUBLIC}/${fastdlKey(path)}`;
