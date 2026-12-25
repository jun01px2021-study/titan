"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * The answers of a form, kept in this tab's session storage so leaving the
 * page and coming back (Back, a refresh, signing in again) keeps them.
 * `initial` fills what the draft lacks; it is read once per `key`.
 * `clear` drops the draft once the form is sent.
 */
export function useSessionDraft<T extends Record<string, string>>(
	key: string,
	initial: T
) {
	const [values, setValues] = useState(initial);
	/** False until the saved draft is read, so it is not overwritten first. */
	const [restored, setRestored] = useState(false);

	useEffect(() => {
		try {
			const raw = sessionStorage.getItem(key);
			const saved: unknown = raw ? JSON.parse(raw) : null;
			if (saved && typeof saved === "object") {
				const strings = Object.entries(saved).filter(
					(e): e is [string, string] => typeof e[1] === "string"
				);
				setValues((v) => ({ ...v, ...Object.fromEntries(strings) }));
			}
		} catch {
			// Storage blocked or a bad draft: start from the known answers.
		}
		setRestored(true);
	}, [key]);

	useEffect(() => {
		if (!restored) {
			return;
		}
		try {
			sessionStorage.setItem(key, JSON.stringify(values));
		} catch {
			// Storage full or blocked: the form still works, only unsaved.
		}
	}, [key, restored, values]);

	const clear = useCallback(() => {
		try {
			sessionStorage.removeItem(key);
		} catch {
			// Nothing to clear.
		}
	}, [key]);

	return [values, setValues, clear] as const;
}
