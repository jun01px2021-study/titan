"use client";

// The requests of the theme designer (#1783), and what every other part of
// the site must hear when the worn design changes.
import type { FlairMine } from "@hype/contracts/flair";
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type {
	ThemeDesign,
	ThemeDesignSaved,
	ThemeDesigns,
} from "@hype/contracts/theme-designs";
import type { ThemeScene } from "@hype/contracts/theme-look";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { FLAIR_QUERY_KEY } from "@/components/flair/use-my-flair";
import { setReadFlair } from "@/components/player/player-levels";
import { ApiError, api } from "@/lib/api-client";

import { type ColorSet, lookOfTheme, SITE_COLORS } from "./design-model";
import type { DraftBody } from "./draft-keeper";
import { colorSets, type NamedSet, sceneHues } from "./scene-colors";

const DESIGNS = "/api/flair/designs";
export const DESIGNS_KEY = ["flair", "designs"] as const;

const one = (id: string) => `${DESIGNS}/${encodeURIComponent(id)}`;

export const designsApi = {
	create: ({ look, name }: DraftBody, last = false) =>
		api.post<ThemeDesign>(DESIGNS, { look, name }, { keepalive: last }),
	keep: (id: string, { look, name }: DraftBody, last = false) =>
		api.put<ThemeDesign>(
			`${one(id)}/draft`,
			{ look, name },
			{ keepalive: last }
		),
	list: () => api.get<ThemeDesigns>(DESIGNS),
	remove: (id: string) => api.delete<{ deleted: true }>(one(id)),
	revert: (id: string) => api.delete<ThemeDesign>(`${one(id)}/draft`),
	save: (id: string, { look, name }: DraftBody) =>
		api.post<ThemeDesignSaved>(`${one(id)}/save`, { look, name }),
	wear: (id: string) => api.post<{ equipped: FlairLoadout }>(`${one(id)}/wear`),
};

/** Sending it again can help: the server or the network was at fault. */
export const canRetry = (error: unknown): boolean =>
	!(error instanceof ApiError) ||
	error.status >= 500 ||
	error.status === 408 ||
	error.status === 429;

/** The list with one design changed, or added at the end. */
export function withDesign(list: ThemeDesigns, design: ThemeDesign) {
	const known = list.designs.some(({ id }) => id === design.id);
	return {
		...list,
		designs: known
			? list.designs.map((old) => (old.id === design.id ? design : old))
			: [...list.designs, design],
	};
}

export const changeList = (
	client: QueryClient,
	change: (list: ThemeDesigns) => ThemeDesigns
) =>
	client.setQueryData<ThemeDesigns>(
		DESIGNS_KEY,
		(list) => list && change(list)
	);

/** Tells the whole site what the member wears now. */
export function useSpreadLook(steamId: string | undefined) {
	const client = useQueryClient();
	const router = useRouter();
	return (equipped: FlairLoadout) => {
		if (steamId) {
			setReadFlair(steamId, equipped);
		}
		client.setQueryData<FlairMine>(
			FLAIR_QUERY_KEY,
			(mine) => mine && { ...mine, equipped }
		);
		router.refresh();
		client.invalidateQueries();
	};
}

/** The color sets of a scene, for the look it is (or will be) in. */
export async function setsOfScene(
	scene: ThemeScene,
	colors: Pick<ColorSet, "day"> = SITE_COLORS
): Promise<NamedSet[]> {
	return colorSets(await sceneHues(scene, colors));
}

/** A shop theme as a design, in the colors of its own picture. */
export async function themeAsLook(theme: string, owned: ReadonlySet<string>) {
	const [first] = await setsOfScene({ kind: "theme", theme });
	const { day, night } = first ?? SITE_COLORS;
	return lookOfTheme(theme, { day, night }, owned);
}
