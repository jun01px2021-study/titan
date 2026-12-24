"use client";

// Wearing a site theme (#1784) from the menus and the try bar. They are on
// every page, so this module stays small: the ids of the themes
// (@hype/contracts/site-themes), never the whole Flair catalogue.
import type { FlairEquipResult, FlairMine } from "@hype/contracts/flair";
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import {
	OWN_SITE_THEME_ITEM,
	SITE_THEMES,
	siteThemeItemId,
} from "@hype/contracts/site-themes";
import type { ThemeDesigns } from "@hype/contracts/theme-designs";
import type { OwnTheme, ThemeLook } from "@hype/contracts/theme-look";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { DESIGNS_KEY, MY_FLAIR_QUERY_KEY } from "@/components/flair/flair-key";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

/** What goes on: an item by its id, a design of the player's own, or nothing. */
export type SiteWear = OwnTheme | string | null;

const dressed = (
	flair: FlairLoadout | null | undefined,
	wear: SiteWear
): FlairLoadout =>
	wear !== null && typeof wear === "object"
		? { ...flair, siteOwn: wear, siteTheme: OWN_SITE_THEME_ITEM }
		: { ...flair, siteOwn: undefined, siteTheme: wear ?? undefined };

/** The viewer with another site theme on: LookSync puts it on the page. */
export const showWornSiteTheme = (me: Me | null, wear: SiteWear): Me | null =>
	me && { ...me, flair: dressed(me.flair, wear) };

const VIEWS = [
	instantView<Me | null, SiteWear, FlairEquipResult>({
		queryKey: ME_QUERY_KEY,
		show: showWornSiteTheme,
	}),
	instantView<FlairMine, SiteWear, FlairEquipResult>({
		queryKey: MY_FLAIR_QUERY_KEY,
		saved: (data, _wear, { equipped }) => ({ ...data, equipped }),
		show: (data, wear) => ({
			...data,
			equipped: dressed(data.equipped, wear),
		}),
	}),
];

const saveWorn = (wear: SiteWear) =>
	wear !== null && typeof wear === "object"
		? api.post<FlairEquipResult>(
				`/api/flair/designs/${encodeURIComponent(wear.id)}/wear`,
				{ places: ["site"] }
			)
		: api.put<FlairEquipResult>("/api/flair/equip", {
				itemId: wear,
				kind: "siteTheme",
			});

/**
 * Wears a site theme by its item id or a design of the player's own (#1947),
 * or takes it off with null.
 */
export function useWearSiteTheme() {
	const client = useQueryClient();
	return useInstantSave<SiteWear, FlairEquipResult>({
		failed: () => "Your look was not changed",
		refresh: () => {
			client.invalidateQueries({ queryKey: ME_QUERY_KEY });
			client.invalidateQueries({ queryKey: MY_FLAIR_QUERY_KEY });
			client.invalidateQueries({ queryKey: DESIGNS_KEY });
		},
		save: saveWorn,
		// The same queue as every other look (components/flair/use-my-flair.ts).
		scope: MY_FLAIR_QUERY_KEY,
		views: VIEWS,
	});
}

type OwnedSiteTheme = (typeof SITE_THEMES)[number];

const NONE: readonly OwnedSiteTheme[] = [];

/**
 * The site themes the viewer owns, in the order of the list: none when signed
 * out, undefined until the answer is here.
 */
export function useOwnedSiteThemes(): readonly OwnedSiteTheme[] | undefined {
	const { data: me } = useMe();
	const { data } = useQuery({
		enabled: Boolean(me),
		queryFn: () => api.get<FlairMine>("/api/flair/mine"),
		queryKey: MY_FLAIR_QUERY_KEY,
	});
	if (me === null) {
		return NONE;
	}
	return (
		data &&
		SITE_THEMES.filter(
			({ id, launched }) => launched && data.owned.includes(siteThemeItemId(id))
		)
	);
}

export interface OwnDesign {
	id: string;
	look: ThemeLook;
	name: string;
}

const NO_DESIGNS: readonly OwnDesign[] = [];

/** The saved designs a Titan+ member can wear on the whole website (#1947). */
export function useOwnDesigns(): readonly OwnDesign[] {
	const { data: me } = useMe();
	const plus = me?.plus === true;
	const { data } = useQuery({
		enabled: plus,
		queryFn: () => api.get<ThemeDesigns>("/api/flair/designs"),
		queryKey: DESIGNS_KEY,
	});
	return plus && data?.plus
		? data.designs.flatMap(({ id, look, name }) =>
				look ? [{ id, look, name }] : []
			)
		: NO_DESIGNS;
}
