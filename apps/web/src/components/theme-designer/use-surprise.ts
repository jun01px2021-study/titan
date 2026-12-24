"use client";

import { useRef, useState } from "react";

import { errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { setsOfScene } from "./designs-api";
import type { Designer } from "./use-designer";

const TOAST = "theme-surprise";

/** "Surprise me": a random look, with a way back to the one before. */
export function useSurprise(designer: Designer) {
	const [pending, setPending] = useState(false);
	const running = useRef(false);
	const surprise = async () => {
		const before = designer.working?.look;
		if (!before || running.current) {
			return;
		}
		running.current = true;
		setPending(true);
		const put = designer.hold();
		try {
			const { randomLook, randomScene } = await import("./random-look");
			const from = { before, owned: designer.owned };
			const scene = randomScene(from);
			const sets = await setsOfScene(scene);
			put(randomLook(scene, sets, from));
			toast.success("Here is a new look.", {
				action: { label: "Undo", onClick: () => put(before) },
				id: TOAST,
			});
		} catch (error) {
			toast.error(errorMessage(error));
		}
		running.current = false;
		setPending(false);
	};
	return { pending, surprise };
}
