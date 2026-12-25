"use client";

import type { MapAddUpload, NewMapFile } from "@hype/contracts/staff-map-adds";
import { useEffect, useRef, useState } from "react";

import { attemptFinished, newIdempotencyKey } from "@/lib/api-client";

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

/** What the API keeps of one upload: an add of staff, or a sponsor's map. */
interface UploadRecord {
	files: readonly NewMapFile[];
	id: string;
	map: string;
}

/** The calls of one kind of upload. */
interface UploadCalls<T extends UploadRecord, Body> {
	/** `key` stays the same when the same upload is sent again. */
	create: (body: Body, key: string) => Promise<T>;
	/** Puts the API's answer in the list on the page. */
	keep: (record: T) => Promise<void>;
	partUrl: (record: T, part: UploadPart) => string;
	/** Reads the list again: which parts are there has changed. */
	refresh: () => Promise<void>;
	/** All parts are there: hand them in. */
	start: (record: T) => Promise<T>;
}

/** One upload, kept so that "Try again" sends only what is missing. */
interface Job<T extends UploadRecord> {
	create: () => Promise<T>;
	/** Parts that are at the server. */
	done: Set<string>;
	files: ReadonlyMap<string, File>;
	onStarted: (record: T) => void;
	parts: readonly UploadPart[];
	record: T | null;
	/** The API refused it: the same upload is not taken up again later. */
	refused: boolean;
	/** Tells the same files and places from others. */
	same: string;
}

export interface MapUploadState extends UploadProgress {
	/** Why it stopped; "" while it runs. */
	error: string;
	/** The record it belongs to; "" until there is one. */
	id: string;
	map: string;
	/** idle: nothing to show. */
	phase: "creating" | "failed" | "idle" | "sending" | "starting";
}

const IDLE: MapUploadState = {
	error: "",
	id: "",
	map: "",
	percent: 0,
	phase: "idle",
	sent: 0,
	total: 0,
};

const byKey = (files: readonly File[]): ReadonlyMap<string, File> =>
	new Map(files.map((file) => [fileKey(file.name), file]));

/** Sends every part that is not there yet, and tells how far it is. */
async function sendFiles(
	{ done, files, parts }: Pick<Job<UploadRecord>, "done" | "files" | "parts">,
	urlOf: (part: UploadPart) => string,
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
				file,
				onSent: (fraction) => tell(part.key, fraction),
				part,
				signal: stopped,
				url: urlOf(part),
			});
		},
		signal,
	});
}

/**
 * One map upload at a time: create its record, send the parts, hand it in.
 * Which API that is, the caller says: ./use-map-upload is the one of staff.
 */
export function usePartsUpload<
	T extends UploadRecord,
	Body extends { files: readonly NewMapFile[] },
>({ create, keep, partUrl, refresh, start }: UploadCalls<T, Body>) {
	const [state, setState] = useState<MapUploadState>(IDLE);
	const job = useRef<Job<T> | null>(null);
	const stop = useRef<AbortController | null>(null);
	useEffect(() => () => stop.current?.abort(), []);

	const run = async (current: Job<T>) => {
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
			const record = current.record ?? (await current.create());
			current.record = record;
			signal.throwIfAborted();
			show({ id: record.id, map: record.map, phase: "sending" });
			await sendFiles(current, (part) => partUrl(record, part), signal, show);
			show({ phase: "starting" });
			const started = await start(record);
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
		/** The record is removed: the same files start a new one. */
		forget: (id: string) => {
			if (job.current?.record?.id === id) {
				job.current = null;
			}
		},
		/** Goes on with an upload of before: `files` are those not all there. */
		resume: (
			record: T,
			there: MapAddUpload,
			files: readonly File[],
			onStarted: (record: T) => void
		) => {
			const next: Job<T> = {
				create: () => Promise.resolve(record),
				done: partsThere(there),
				files: byKey(files),
				onStarted,
				parts: uploadParts(record.files),
				record,
				refused: false,
				same: "",
			};
			job.current = next;
			setState({ ...IDLE, id: record.id, map: record.map, phase: "sending" });
			return run(next);
		},
		retry: () => (job.current ? run(job.current) : undefined),
		start: (
			map: string,
			body: Body,
			files: readonly File[],
			onStarted: (record: T) => void
		) => {
			const same = JSON.stringify([
				body,
				files.map((file) => file.lastModified),
			]);
			const old = job.current;
			const key = newIdempotencyKey();
			const next: Job<T> =
				old && old.same === same && !old.refused
					? old
					: {
							create: () => create(body, key),
							done: new Set(),
							files: byKey(files),
							onStarted,
							parts: uploadParts(body.files),
							record: null,
							refused: false,
							same,
						};
			job.current = next;
			setState({ ...IDLE, map, phase: "creating" });
			return run(next);
		},
		state,
	};
}
