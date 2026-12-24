"use client";

import type { FlairEquipResult, FlairMine } from "@hype/contracts/flair";
import { type FlairKind, wearFlair } from "@hype/contracts/flair-catalog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { setReadFlair } from "@/components/player/player-levels";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import type { Me } from "@/lib/types";

export const FLAIR_QUERY_KEY = ["flair", "mine"] as const;

interface FlairPick {
	itemId: string | null;
	kind: FlairKind;
}

function showEquipped(data: FlairMine, { itemId, kind }: FlairPick): FlairMine {
	return { ...data, equipped: wearFlair(data.equipped, kind, itemId) };
}

const FLAIR_VIEWS = [
	instantView<FlairMine, FlairPick, FlairEquipResult>({
		queryKey: FLAIR_QUERY_KEY,
		saved: (data, _vars, { equipped }) => ({ ...data, equipped }),
		show: showEquipped,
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
	const equip = useInstantSave<FlairPick, FlairEquipResult>({
		failed: () => "Your look was not changed",
		onSaved: ({ equipped }) => {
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
		save: (body) => api.put<FlairEquipResult>("/api/flair/equip", body),
		scope: FLAIR_QUERY_KEY,
		views: FLAIR_VIEWS,
	});
	return { equip, mine };
}
