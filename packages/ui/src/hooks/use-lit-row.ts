"use client";

import { type RefObject, useEffect, useState } from "react";

const LIT_ROW = '[cmdk-item][aria-selected="true"]';

/**
 * The id of the row a cmdk list has lit, for the input's
 * `aria-activedescendant`. cmdk only keeps that id up to date for rows the
 * viewer moved to: a row lit by the list's owner, or one that went away with
 * new results, left a screen reader with the wrong row or none (#2172).
 */
export function useLitRow(
	input: RefObject<HTMLElement | null>
): string | undefined {
	const [id, setId] = useState<string | undefined>();
	useEffect(() => {
		const root = input.current?.closest("[cmdk-root]");
		if (!root) {
			return;
		}
		const read = () => setId(root.querySelector(LIT_ROW)?.id || undefined);
		read();
		const observer = new MutationObserver(read);
		observer.observe(root, {
			attributeFilter: ["aria-selected"],
			attributes: true,
			childList: true,
			subtree: true,
		});
		return () => observer.disconnect();
	}, [input]);
	return id;
}
