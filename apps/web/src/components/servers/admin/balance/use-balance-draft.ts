"use client";

import type { BalanceListId } from "@hype/contracts/balance/lists";
import { useEffect, useState } from "react";

import {
	type BalanceDraft,
	draftKey,
	NO_DRAFT,
	readDraft,
} from "./balance-draft";

/** The unsaved changes of a list, kept in this browser. */
export function useBalanceDraft(
	list: BalanceListId
): [BalanceDraft, (draft: BalanceDraft) => void] {
	const [draft, setDraft] = useState(NO_DRAFT);
	useEffect(() => {
		try {
			setDraft(readDraft(localStorage.getItem(draftKey(list))));
		} catch {
			// No storage: the draft lasts as long as the page.
		}
	}, [list]);
	return [
		draft,
		(next) => {
			setDraft(next);
			try {
				if (next.edits.length === 0) {
					localStorage.removeItem(draftKey(list));
				} else {
					localStorage.setItem(draftKey(list), JSON.stringify(next));
				}
			} catch {
				// As above.
			}
		},
	];
}
