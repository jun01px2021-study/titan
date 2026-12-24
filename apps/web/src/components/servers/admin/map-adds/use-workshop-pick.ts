"use client";

import {
	mapNameProblem,
	type WorkshopMap,
	workshopIdOf,
} from "@hype/contracts/staff-map-adds";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { workshopMapQuery } from "./map-add-queries";

const NOT_A_LINK =
	"Paste the link of a Steam Workshop map, or the number at its end.";

export interface WorkshopPick {
	clear: () => void;
	error: unknown;
	item: WorkshopMap | null;
	loading: boolean;
	lookUp: () => void;
	/** The map's file name: what the item says until staff type another. */
	map: string;
	/** Why the map name cannot be used; null when it can. */
	mapProblem: string | null;
	setMap: (map: string) => void;
	setText: (text: string) => void;
	text: string;
	/** Why the text is no Workshop item; "" when it is or was not looked up. */
	textProblem: string;
}

/** A Workshop link or id, the item behind it, and the map name to save it as. */
export function useWorkshopPick(): WorkshopPick {
	const [text, setText] = useState("");
	const [textProblem, setTextProblem] = useState("");
	const [asked, setAsked] = useState<string | null>(null);
	const [typed, setTyped] = useState<string | null>(null);
	const found = useQuery({
		...workshopMapQuery(asked ?? ""),
		enabled: asked !== null,
	});
	const item = asked === null ? null : (found.data ?? null);
	const map = (typed ?? item?.map ?? "").trim();
	const change = (next: string) => {
		setText(next);
		setTextProblem("");
		setAsked(null);
		setTyped(null);
	};
	return {
		clear: () => change(""),
		error: asked === null || item || found.isFetching ? null : found.error,
		item,
		loading: asked !== null && found.isFetching && !item,
		lookUp: () => {
			const id = workshopIdOf(text);
			setTextProblem(id ? "" : NOT_A_LINK);
			setTyped(null);
			if (id && id === asked) {
				found.refetch();
			}
			setAsked(id);
		},
		map,
		mapProblem: map
			? mapNameProblem(map)
			: "Type the name of the map file, such as cp_example.",
		setMap: setTyped,
		setText: change,
		text,
		textProblem,
	};
}
