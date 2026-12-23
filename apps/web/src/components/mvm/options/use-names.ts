"use client";

// The names a picker offers (#1618): its list, loaded when it first opens,
// with those the mission at hand has.

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { nameId } from "@/lib/mvm/names/entry";
import { indexNames, type NameIndex, withOwn } from "@/lib/mvm/names/join";
import { hasList, loadNames } from "@/lib/mvm/names/lists";
import { type NameKind, ownNames } from "@/lib/mvm/names/own";

import { useMissionScene } from "../mission-scene";

const NO_NAMES = indexNames([]);
const BY_MAP: ReadonlySet<NameKind> = new Set(["entity", "path", "spawnpoint"]);

/** The list of a kind once it is there. Only `wanted` fetches it. */
function useNameList(kind: NameKind, wanted: boolean) {
	const { mission } = useMissionScene();
	const map = BY_MAP.has(kind) ? mission.map : "";
	const bases = kind === "template" ? mission.bases : [];
	return useQuery({
		enabled: wanted && hasList(kind),
		queryFn: async () =>
			indexNames(hasList(kind) ? await loadNames(kind, { bases, map }) : []),
		queryKey: ["mvm", "names", kind, map, bases],
		staleTime: Number.POSITIVE_INFINITY,
		// Sets and maps cannot be merged with an older answer.
		structuralSharing: false,
	});
}

/** Everything to pick from, from the first time a picker opens. */
export function useNames(
	kind: NameKind,
	open: boolean
): { failed: boolean; index: NameIndex; loading: boolean } {
	const { mission } = useMissionScene();
	const [opened, setOpened] = useState(open);
	if (open && !opened) {
		setOpened(true);
	}
	const { data, isError, isLoading } = useNameList(kind, opened);
	const index = useMemo(
		() => (opened ? withOwn(data, ownNames(mission, kind).entries) : NO_NAMES),
		[data, kind, mission, opened]
	);
	return { failed: isError, index, loading: isLoading };
}

/** Whether a written name is in no list that is loaded. */
export function useMissing(kind: NameKind, value: string): boolean {
	const { mission } = useMissionScene();
	const { data } = useNameList(kind, false);
	const listed = useMemo(
		() => new Set(data?.entries.map(({ item }) => nameId(item.name))),
		[data]
	);
	const name = nameId(value, kind === "sound");
	const known = hasList(kind) ? listed.size > 0 : true;
	return (
		known &&
		name !== "" &&
		!listed.has(name) &&
		!ownNames(mission, kind).defined.has(value.trim().toLowerCase())
	);
}

/** The players' own spawn points are only in the search. */
const BOT = /bot/i;

/** The points robots can come from: the map's, else those most maps have. */
export function useSpawnPoints(): readonly string[] {
	const { spawnPoints } = useMissionScene();
	const { data } = useNameList("spawnpoint", true);
	return useMemo(() => {
		const onMap = data?.entries.map(({ item }) => item.name) ?? [];
		const forBots = onMap.filter((name) => BOT.test(name));
		return forBots.length > 0 ? forBots : spawnPoints;
	}, [data, spawnPoints]);
}
