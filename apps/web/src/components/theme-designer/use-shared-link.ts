"use client";

import { useEffect, useRef } from "react";

import { toast } from "@/lib/toast";

import { designOfHash, isDesignHash, type SharedDesign } from "./share-link";
import type { Designer } from "./use-designer";

/** Puts a design from a link on the page, or says why it cannot. */
function take(designer: Designer, shared: SharedDesign) {
	const { full, limit, plus } = designer;
	if (!plus) {
		designer.setLook(shared.look);
		toast.success("Here is the design from the link.", {
			action: { label: "Undo", onClick: () => designer.go("undo") },
		});
	} else if (full) {
		toast.error(
			`You have ${limit} of ${limit} designs. Delete one, then open the link again.`
		);
	} else {
		designer.copy(shared);
		toast.success(`"${shared.name}" is now one of your designs.`);
	}
}

/** Opens the design a link brought along, once the member's own are there. */
export function useSharedLink(designer: Designer) {
	const latest = useRef(designer);
	useEffect(() => {
		latest.current = designer;
	});
	const ready = designer.working !== null;
	useEffect(() => {
		if (!ready) {
			return;
		}
		const read = async () => {
			const { hash, pathname, search } = window.location;
			if (!isDesignHash(hash)) {
				return;
			}
			// Once is enough: a reload must not bring it again.
			window.history.replaceState(
				window.history.state,
				"",
				`${pathname}${search}`
			);
			const shared = await designOfHash(hash);
			if (shared) {
				take(latest.current, shared);
			} else {
				toast.error("There is no design in this link.");
			}
		};
		read();
		window.addEventListener("hashchange", read);
		return () => window.removeEventListener("hashchange", read);
	}, [ready]);
}
