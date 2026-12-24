"use client";

import { useEffect, useRef, useState } from "react";

/** A picture's settings must rest this long before a preview is made. */
const REST_MS = 500;

/**
 * An address of the file `make` gives, for a preview that takes addresses.
 * A new one is made once `key` rested for a moment. The 3D previews may load
 * an address long after they got it, so none is taken back before the studio
 * closes.
 */
export function useFileUrl(
	key: string,
	make: (signal: AbortSignal) => Promise<File>
): string | null {
	const [url, setUrl] = useState<string | null>(null);
	const made = useRef<string[]>([]);
	const latest = useRef(make);
	latest.current = make;

	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for everything `make` uses
	useEffect(() => {
		const control = new AbortController();
		const { signal } = control;
		const timer = setTimeout(async () => {
			try {
				const file = await latest.current(signal);
				if (!signal.aborted) {
					const address = URL.createObjectURL(file);
					made.current.push(address);
					setUrl(address);
				}
			} catch {
				// The preview before it stays; saving says what is wrong.
			}
		}, REST_MS);
		return () => {
			clearTimeout(timer);
			control.abort();
		};
	}, [key]);

	useEffect(
		() => () => {
			for (const address of made.current) {
				URL.revokeObjectURL(address);
			}
			made.current = [];
		},
		[]
	);

	return url;
}
