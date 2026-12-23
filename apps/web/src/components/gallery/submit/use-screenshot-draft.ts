"use client";

import { newIdempotencyKey } from "@hype/contracts/idempotency";
import { useCallback, useEffect, useRef, useState } from "react";

import {
	fileProblem,
	pixelProblem,
	type ScreenshotLimits,
	yearFromName,
} from "./submissions";

export interface PickedPicture {
	file: File;
	/** Width and height in pixels, once the browser has read the file. */
	size: [number, number] | null;
	url: string;
}

export interface ScreenshotDraft {
	caption: string;
	/** The same until something in the form changes (see `sendScreenshot`). */
	key: string;
	map: string | null;
	picture: PickedPicture | null;
	/** What is wrong with the picture that was picked last. */
	problem: string | null;
	showName: boolean;
	/** Null until the player picks one, or the file's name says it. */
	year: number | null;
	/** `year` was read from the file's name: another file changes it. */
	yearFromFile: boolean;
}

const empty = (showName = true): ScreenshotDraft => ({
	caption: "",
	key: newIdempotencyKey(),
	map: null,
	picture: null,
	problem: null,
	showName,
	year: null,
	yearFromFile: false,
});

/**
 * The form's content. It lives above the dialog, so a drawer pulled shut by
 * accident (or closed with Back) still has the picture when it opens again.
 * `limits` are the server's (`GET /status`).
 */
export function useScreenshotDraft(limits: ScreenshotLimits) {
	const [draft, setDraft] = useState<ScreenshotDraft>(empty);
	const url = useRef<string | null>(null);

	const keepUrl = useCallback((next: string | null) => {
		if (url.current) {
			URL.revokeObjectURL(url.current);
		}
		url.current = next;
	}, []);
	useEffect(() => () => keepUrl(null), [keepUrl]);

	const edit = useCallback(
		(
			patch: Partial<
				Pick<ScreenshotDraft, "caption" | "map" | "showName" | "year">
			>
		) =>
			setDraft((was) => ({
				...was,
				...patch,
				key: newIdempotencyKey(),
				yearFromFile: was.yearFromFile && patch.year === undefined,
			})),
		[]
	);

	const pick = useCallback(
		(file: File) => {
			const problem = fileProblem(file, limits);
			const picture = problem
				? null
				: { file, size: null, url: URL.createObjectURL(file) };
			keepUrl(picture?.url ?? null);
			const named = yearFromName(file.name);
			setDraft((was) => ({
				...was,
				key: newIdempotencyKey(),
				picture,
				problem,
				year: named ?? (was.yearFromFile ? null : was.year),
				yearFromFile: named !== null,
			}));
		},
		[keepUrl, limits]
	);

	/** The preview has loaded: now the size in pixels is known. */
	const measured = useCallback(
		(width: number, height: number) =>
			setDraft((was) =>
				was.picture
					? {
							...was,
							picture: { ...was.picture, size: [width, height] },
							problem: pixelProblem(width, height, limits),
						}
					: was
			),
		[limits]
	);

	/** The browser could not draw the file. */
	const unreadable = useCallback(() => {
		keepUrl(null);
		setDraft((was) => ({
			...was,
			picture: null,
			problem: "This file could not be read as a picture.",
		}));
	}, [keepUrl]);

	const clear = useCallback(() => {
		keepUrl(null);
		setDraft((was) => empty(was.showName));
	}, [keepUrl]);

	return { clear, draft, edit, measured, pick, unreadable };
}
