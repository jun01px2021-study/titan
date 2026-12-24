"use client";

import { wardrobeKindOf } from "@hype/contracts/wardrobe-catalog";
import type { WornLooks } from "@hype/contracts/worn-look";
import type { MercSpec } from "@hype/tf-stage";
import { useQuery } from "@tanstack/react-query";

import { useCatalog } from "@/components/tf2/use-catalog";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { poseFigure, poseSpec } from "./pose-spec";
import { useWardrobeCatalog } from "./use-wardrobe-catalog";
import { wardrobeArmed, wardrobeClasses } from "./wardrobe-models";

/** What the viewer last wore in game; shared with the profile and the avatar
 * picker. `read` once it is known, or known to be nothing. */
function useOwnLooks() {
	const me = useMe();
	const steamId = me.data?.profile?.steamId;
	const looks = useQuery({
		enabled: Boolean(steamId),
		queryFn: () => api.get<WornLooks>(`/api/worn-look/players/${steamId}`),
		queryKey: ["worn-look", steamId],
		retry: 1,
		staleTime: 5 * 60_000,
	});
	return {
		looks: looks.data?.looks ?? [],
		read: !(me.isPending || (steamId && looks.isPending)),
	};
}

/** The figure of a pose's tile, on the class asked for where it can do it;
 * null while something it needs is on its way. */
export function usePoseSpec(
	id: string,
	asked: string | undefined
): MercSpec | null {
	const item = { id, kind: wardrobeKindOf(id) ?? "stance" };
	const list = useWardrobeCatalog();
	const { looks, read } = useOwnLooks();
	const able = list.data?.items.find((listed) => listed.id === id)?.classes;
	const figure = poseFigure(wardrobeClasses(able), asked, looks);
	const known = read && !list.isPending;
	const dressed = figure.look !== null || wardrobeArmed(item, figure.cls);
	const { catalog, state } = useCatalog(figure.cls, known && dressed);
	return known && !(dressed && state === "loading")
		? poseSpec(item, figure, catalog)
		: null;
}
