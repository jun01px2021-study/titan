"use client";

// The TF2 item catalog of one class, fetched once a page by the stage, and
// the same with the class's taunts beside it.

import {
	type ClassCatalog,
	DEFAULT_ASSET_BASE,
	fetchCatalog,
	type TfClass,
} from "@hype/tf-stage";
import { useEffect, useMemo, useState } from "react";

import { useTauntsFile } from "./item-look/use-item-look";
import { withTaunts } from "./loadout-kit";

export type CatalogState =
	| { catalog: ClassCatalog; state: "ready" }
	| { catalog: null; state: "loading" | "failed" };

const LOADING: CatalogState = { catalog: null, state: "loading" };

/** `active` false (a skeleton's sample card) fetches nothing and stays loading. */
export function useCatalog(cls: TfClass, active = true): CatalogState {
	const [loaded, setLoaded] = useState<{
		answer: CatalogState;
		cls: TfClass;
	} | null>(null);

	useEffect(() => {
		if (!active) {
			return;
		}
		let live = true;
		fetchCatalog(DEFAULT_ASSET_BASE, cls)
			.then((catalog): CatalogState => ({ catalog, state: "ready" }))
			.catch((): CatalogState => ({ catalog: null, state: "failed" }))
			.then((answer) => {
				if (live) {
					setLoaded({ answer, cls });
				}
			});
		return () => {
			live = false;
		};
	}, [active, cls]);

	// The catalog of the class before this one never stands in for this one.
	return loaded?.cls === cls ? loaded.answer : LOADING;
}

/** How the list of taunts is doing; "none" while none has been published. */
export type TauntsState = "failed" | "loading" | "none" | "ready";

/** The class's catalog with its taunts, which it does not wait for. `wanted`
 * false leaves them out and never asks for them. */
export function useKitCatalog(
	cls: TfClass,
	active = true,
	wanted = true
): CatalogState & { taunts: TauntsState } {
	const { catalog: bare, state } = useCatalog(cls, active);
	const { data, isError } = useTauntsFile(active && wanted);
	const catalog = useMemo(
		() => (bare && data ? withTaunts(bare, data, cls) : bare),
		[bare, cls, data]
	);
	let taunts: TauntsState = "loading";
	if (isError) {
		taunts = "failed";
	} else if (data !== undefined) {
		taunts = data === null ? "none" : "ready";
	}
	return catalog
		? { catalog, state: "ready", taunts }
		: {
				catalog: null,
				state: state === "failed" ? state : "loading",
				taunts,
			};
}
