"use client";

// The TF2 item catalog of one class with the class's taunts beside it.

import type { TfClass } from "@hype/tf-stage";
import { useMemo } from "react";

import { useTauntsFile } from "./item-look/use-item-look";
import { withTaunts } from "./taunt-catalog";
import { type CatalogState, useCatalog } from "./use-catalog";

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
