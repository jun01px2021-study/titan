"use client";

import type { MapAdd, MapAddUpload } from "@hype/contracts/staff-map-adds";
import { useEffect, useRef, useState } from "react";

import { attemptFinished, newIdempotencyKey } from "@/lib/api-client";

import {
	createMapAdd,
	type NewMapAdd,
	startMapAdd,
	tellAdded,
	useKeepMapAdd,
	useRefreshMapAdds,
} from "./map-add-queries";
import { sendPart, uploadProblem } from "./send-part";
import {
	fileKey,
	partsThere,
	sendParts,
	type UploadPart,
	type UploadProgress,
	uploadParts,
	uploadProgress,
} from "./upload-plan";

type UploadBody = Extract<NewMapAdd, { source: "upload" }>;

/** One upload, kept so that "Try again" sends only what is missing. */
interface Job {
	add: MapAdd | null;
	body: UploadBody;
	/** Parts that are at the server. */
	done: Set<string>;
	files: ReadonlyMap<string, File>;
	idempotencyKey: string;
	onStarted: (add: MapAdd) => void;
	parts: readonly UploadPart[];
	/** The API refused it: the same upload is not taken up again later. */
	refused: boolean;
	/** Tells the same files and places from others. */
	same: string;
}

export interface MapUploadState extends UploadProgress {
	/** The add it belongs to; "" until there is one. */
	addId: string;
	/** Why it stopped; "" while it runs. */
	error: string;
	map: string;
	/** idle: nothing to show. */
	phase: "creating" | "failed" | "idle" | "sending" | "starting";
}

const IDLE: MapUploadState = {
	addId: "",
	error: "",
	map: "",
	percent: 0,
	phase: "idle",
	sent: 0,
	total: 0,
};

const newJob = (
	body: UploadBody,
	files: readonly File[],
	same: string,
	onStarted: (add: MapAdd) => void
): Job => ({
	add: null,
	body,
	done: new Set(),
	files: new Map(files.map((file) => [fileKey(file.name), file])),
	idempotencyKey: newIdempotencyKey(),
	onStarted,
	parts: uploadParts(body.files),
	refused: false,
	same,
});

/** Sends every part that is not there yet, and tells how far it is. */
async function sendFiles(
	{ add, done, files, parts }: Job & { add: MapAdd },
	signal: AbortSignal,
	onProgress: (progress: UploadProgress) => void
) {
	const sent = new Map([...done].map((key) => [key, 1]));
	const tell = (key: string, fraction: number) => {
		sent.set(key, fraction);
		if (!signal.aborted) {
			onProgress(uploadProgress(parts, sent));
		}
	};
	onProgress(uploadProgress(parts, sent));
	await sendParts({
		onDone: ({ key }) => {
			done.add(key);
			tell(key, 1);
		},
		onRetry: ({ key }) => tell(key, 0),
		parts: parts.filter((part) => !done.has(part.key)),
		send: (part, stopped) => {
			const file = files.get(part.file);
			if (!file) {
				throw new Error(`${part.file} is missing`);
			}
			return sendPart({
				addId: add.id,
				file,
				onSent: (fraction) => tell(part.key, fraction),
				part,
				signal: stopped,
			});
		},
		signal,
	});
}

/** One map upload at a time: create the add, send the parts, start the job. */
export function useMapUpload() {
	const keep = useKeepMapAdd();
	const refresh = useRefreshMapAdds();
	const [state, setState] = useState<MapUploadState>(IDLE);
	const job = useRef<Job | null>(null);
	const stop = useRef<AbortController | null>(null);
	useEffect(() => () => stop.current?.abort(), []);

	const run = async (current: Job) => {
		const controller = new AbortController();
		const { signal } = controller;
		stop.current = controller;
		const show = (next: Partial<MapUploadState>) => {
			if (!signal.aborted) {
				setState((old) => ({ ...old, ...next }));
			}
		};
		try {
			show({ error: "", phase: "creating" });
			const add =
				current.add ??
				(await createMapAdd(current.body, current.idempotencyKey));
			current.add = add;
			signal.throwIfAborted();
			show({ addId: add.id, map: add.map, phase: "sending" });
			await sendFiles({ ...current, add }, signal, show);
			show({ phase: "starting" });
			const started = await startMapAdd(add.id);
			job.current = null;
			if (!signal.aborted) {
				setState(IDLE);
				current.onStarted(started);
			}
			await keep(started);
		} catch (error) {
			current.refused = attemptFinished(error);
			show({ error: uploadProblem(error), phase: "failed" });
		}
	};

	return {
		/** Stops sending. The same files and places go on where this one stopped. */
		cancel: () => {
			stop.current?.abort();
			setState(IDLE);
			return refresh();
		},
		/** The add is removed: the same files start a new one. */
		forget: (addId: string) => {
			if (job.current?.add?.id === addId) {
				job.current = null;
			}
		},
		/** Goes on with an upload of before: `files` are those not all there. */
		resume: (add: MapAdd, upload: MapAddUpload, files: readonly File[]) => {
			const body: UploadBody = {
				files: add.files.map(({ name, size }) => ({ name, size })),
				poolIds: add.poolIds,
				serverIds: add.serverIds,
				source: "upload",
				templateIds: add.templateIds,
			};
			const next: Job = {
				...newJob(body, files, "", tellAdded),
				add,
				done: partsThere(upload),
			};
			job.current = next;
			setState({ ...IDLE, addId: add.id, map: add.map, phase: "sending" });
			return run(next);
		},
		retry: () => (job.current ? run(job.current) : undefined),
		start: (
			map: string,
			body: UploadBody,
			files: readonly File[],
			onStarted: (add: MapAdd) => void
		) => {
			const same = JSON.stringify([
				body,
				files.map((file) => file.lastModified),
			]);
			const old = job.current;
			const next =
				old && old.same === same && !old.refused
					? old
					: newJob(body, files, same, onStarted);
			job.current = next;
			setState({ ...IDLE, map, phase: "creating" });
			return run(next);
		},
		state,
	};
}

export type MapUpload = ReturnType<typeof useMapUpload>;
