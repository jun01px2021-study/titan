"use client";

// Wearing a site theme (#1784) from the menus and the try bar. They are on
// every page, so this module stays small: the ids of the themes
// (@hype/contracts/site-themes), never the whole Flair catalogue.
import type { FlairEquipResult, FlairMine } from "@hype/contracts/flair";
import { SITE_THEMES, siteThemeItemId } from "@hype/contracts/site-themes";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { MY_FLAIR_QUERY_KEY } from "@/components/flair/flair-key";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

/** The viewer with another site theme on: LookSync puts it on the page. */
export const showWornSiteTheme = (
	me: Me | null,
	itemId: string | null
): Me | null =>
	me && { ...me, flair: { ...me.flair, siteTheme: itemId ?? undefined } };

const VIEWS = [
	instantView<Me | null, string | null, FlairEquipResult>({
		queryKey: ME_QUERY_KEY,
		show: showWornSiteTheme,
	}),
	instantView<FlairMine, string | null, FlairEquipResult>({
		queryKey: MY_FLAIR_QUERY_KEY,
		saved: (data, _itemId, { equipped }) => ({ ...data, equipped }),
		show: (data, itemId) => ({
			...data,
			equipped: { ...data.equipped, siteTheme: itemId ?? undefined },
		}),
	}),
];

/** Wears a site theme by its item id, or takes it off with null. */
export function useWearSiteTheme() {
	const client = useQueryClient();
	return useInstantSave<string | null, FlairEquipResult>({
		failed: () => "Your look was not changed",
		refresh: () => {
			client.invalidateQueries({ queryKey: ME_QUERY_KEY });
			client.invalidateQueries({ queryKey: MY_FLAIR_QUERY_KEY });
		},
		save: (itemId) =>
			api.put<FlairEquipResult>("/api/flair/equip", {
				itemId,
				kind: "siteTheme",
			}),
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
