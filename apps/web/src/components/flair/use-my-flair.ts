"use client";

import type { FlairEquipResult, FlairMine } from "@hype/contracts/flair";
import {
	type FlairKind,
	type FlairLoadout,
	takeOffFlairSet,
	wearFlair,
	wearFlairSet,
} from "@hype/contracts/flair-catalog";
import { OWN_THEME_ID, type OwnTheme } from "@hype/contracts/theme-look";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { MY_FLAIR_QUERY_KEY } from "@/components/flair/flair-key";
import { setReadFlair } from "@/components/player/player-levels";
import { showWornSiteTheme } from "@/components/site-themes/use-wear-site-theme";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

export const FLAIR_QUERY_KEY = MY_FLAIR_QUERY_KEY;

interface FlairPick {
	itemId: string | null;
	kind: FlairKind;
}

function showEquipped(data: FlairMine, { itemId, kind }: FlairPick): FlairMine {
	return { ...data, equipped: wearFlair(data.equipped, kind, itemId) };
}

/** A whole set put on or taken off in one step (#1850). */
export interface FlairSetPick {
	itemIds: string[];
	on: boolean;
}

function showSet(data: FlairMine, { itemIds, on }: FlairSetPick): FlairMine {
	const change = on ? wearFlairSet : takeOffFlairSet;
	return { ...data, equipped: change(data.equipped, itemIds) };
}

/** The look with a design of the player's own on the profile, as the server
 * stores it (services/flair/own-theme/designs.ts, wearDesign). */
export const withOwnTheme = (
	equipped: FlairLoadout,
	own: OwnTheme
): FlairLoadout => ({
	...equipped,
	own,
	theme: OWN_THEME_ID,
	themeOver: undefined,
});

const keepSaved = (
	data: FlairMine,
	_vars: unknown,
	{ equipped }: FlairEquipResult
): FlairMine => ({ ...data, equipped });

const FLAIR_VIEWS = [
	instantView<FlairMine, FlairPick, FlairEquipResult>({
		queryKey: FLAIR_QUERY_KEY,
		saved: keepSaved,
		show: showEquipped,
	}),
	// A site theme is on the page itself (LookSync), so it changes on the press.
	instantView<Me | null, FlairPick, FlairEquipResult>({
		queryKey: ME_QUERY_KEY,
		show: (me, { itemId, kind }) =>
			kind === "siteTheme" ? showWornSiteTheme(me, itemId) : me,
	}),
];
const SET_VIEWS = [
	instantView<FlairMine, FlairSetPick, FlairEquipResult>({
		queryKey: FLAIR_QUERY_KEY,
		saved: keepSaved,
		show: showSet,
	}),
];
const OWN_VIEWS = [
	instantView<FlairMine, OwnTheme, FlairEquipResult>({
		queryKey: FLAIR_QUERY_KEY,
		saved: keepSaved,
		show: (data, own) => ({
			...data,
			equipped: withOwnTheme(data.equipped, own),
		}),
	}),
];

/**
 * Owned Flair and the equip call, shared by Loadout, the backpack and the
 * servers lobby figure. A module of its own: the lobby needs the data, not
 * the Loadout editor around it (profile-look.tsx). What is worn shows in many
 * places, so a saved change refreshes the whole page (#1525). `enabled` is
 * false where a visitor may be signed out: then nothing is read.
 */
export function useMyFlair(enabled = true) {
	const queryClient = useQueryClient();
	const router = useRouter();
	const mine = useQuery({
		enabled,
		queryFn: () => api.get<FlairMine>("/api/flair/mine"),
		queryKey: FLAIR_QUERY_KEY,
	});
	/** One change and one set wait for each other: both write the same look. */
	const shared = {
		failed: () => "Your look was not changed",
		onSaved: ({ equipped }: FlairEquipResult) => {
			const me = queryClient.getQueryData<Me | null>(ME_QUERY_KEY);
			if (me?.user.steamId) {
				setReadFlair(me.user.steamId, equipped);
			}
			// Posts, chat, comments and boards on this page show it at once, and so
			// do the parts drawn on the server.
			router.refresh();
		},
		refresh: () => {
			queryClient.invalidateQueries();
		},
		scope: FLAIR_QUERY_KEY,
	};
	const equip = useInstantSave<FlairPick, FlairEquipResult>({
		...shared,
		save: (body) => api.put<FlairEquipResult>("/api/flair/equip", body),
		views: FLAIR_VIEWS,
	});
	const equipSet = useInstantSave<FlairSetPick, FlairEquipResult>({
		...shared,
		save: (body) => api.put<FlairEquipResult>("/api/flair/equip-set", body),
		views: SET_VIEWS,
	});
	/** A saved design of the player's own goes on the profile (#2009). */
	const wearOwn = useInstantSave<OwnTheme, FlairEquipResult>({
		...shared,
		save: ({ id }) =>
			api.post<FlairEquipResult>(
				`/api/flair/designs/${encodeURIComponent(id)}/wear`,
				{ places: ["profile"] }
			),
		views: OWN_VIEWS,
	});
	return { equip, equipSet, mine, wearOwn };
}
