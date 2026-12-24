"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PictureError } from "@/lib/picture-error";
import { openSource, type StudioSource } from "@/lib/studio/source";

export type StudioSourceState =
	| { fileName: string; status: "reading" }
	| { message: string; status: "error" }
	| { source: StudioSource; status: "ready" }
	| { status: "empty" };

/** The file on the studio's table: opened, refused with a reason, or none.
 * Closed when another one is chosen or the studio closes. */
export function useStudioSource(takesVideo: boolean) {
	const [state, setState] = useState<StudioSourceState>({ status: "empty" });
	const held = useRef<StudioSource | null>(null);
	const run = useRef(0);

	const drop = useCallback(() => {
		run.current += 1;
		held.current?.close();
		held.current = null;
	}, []);

	const pick = useCallback(
		async (file: File) => {
			drop();
			const mine = run.current;
			setState({ fileName: file.name, status: "reading" });
			try {
				const source = await openSource(file, takesVideo);
				if (mine !== run.current) {
					source.close();
					return;
				}
				held.current = source;
				setState({ source, status: "ready" });
			} catch (error) {
				if (mine === run.current) {
					setState({
						message:
							error instanceof PictureError
								? error.message
								: "Your browser could not open that file. Try another one.",
						status: "error",
					});
				}
			}
		},
		[drop, takesVideo]
	);

	const clear = useCallback(() => {
		drop();
		setState({ status: "empty" });
	}, [drop]);

	useEffect(() => drop, [drop]);

	return { clear, pick, state };
}
