// A part of the launcher that the first window does not need (#1459): a page
// or a window of its own chunk, so the launcher starts without reading it.
// Not React's `lazy`: that shows its fallback first even when the code is
// there, and keeps it up for a moment, which is a blank page on each click.
import { type ComponentType, type ReactNode, useEffect, useState } from "react";

export interface LatePart {
	/** Reads the code; asked again it answers with what is there. */
	load: () => Promise<unknown>;
}

/** Draws nothing until the code is read, and at once after that. */
export function late<P extends object>(
	read: () => Promise<ComponentType<P>>
): ((props: P) => ReactNode) & LatePart {
	let ready: ComponentType<P> | null = null;
	const load = async () => {
		ready ??= await read();
		return ready;
	};
	function Late(props: P) {
		const [Part, setPart] = useState(() => ready);
		useEffect(() => {
			if (Part) {
				return;
			}
			load()
				.then((part) => setPart(() => part))
				.catch((error: unknown) =>
					// Thrown while drawing, so the error screen shows it.
					setPart(() => {
						throw error;
					})
				);
		}, [Part]);
		return Part ? <Part {...props} /> : null;
	}
	return Object.assign(Late, { load });
}
