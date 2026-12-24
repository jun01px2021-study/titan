"use client";

import type { FlairMine } from "@hype/contracts/flair";
import type {
	WardrobeEquip,
	WardrobeEquipResult,
	WardrobeResponse,
} from "@hype/contracts/wardrobe";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { WARDROBE_KEY } from "@/components/commerce/use-site-shop";
import { errorMessage } from "@/components/core/use-settings";
import { FLAIR_QUERY_KEY } from "@/components/flair/use-my-flair";
import { setReadFlair } from "@/components/player/player-levels";
import { api } from "@/lib/api-client";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";
import type { Me } from "@/lib/types";

/**
 * Wear a Wardrobe item, or take one off with a null `itemId`. The figure that
 * wears it stands on the profile and the podiums, so a saved change refreshes
 * the whole page, as a profile item's does (components/flair/use-my-flair.ts).
 * An Unusual goes on their avatar with the flair, so that is read again too.
 */
export function useWearWardrobe() {
	const queryClient = useQueryClient();
	const router = useRouter();
	return useMutation({
		mutationFn: (body: WardrobeEquip) =>
			api.put<WardrobeEquipResult>("/api/wardrobe/equip", body),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async ({ equipped }) => {
			// A read that started before the save must not land after it.
			await queryClient.cancelQueries({ queryKey: WARDROBE_KEY });
			queryClient.setQueriesData<WardrobeResponse>(
				{ queryKey: WARDROBE_KEY },
				(old) => (old?.owned ? { ...old, equipped } : old)
			);
			queryClient.invalidateQueries();
			router.refresh();
			const me = queryClient.getQueryData<Me | null>(ME_QUERY_KEY);
			if (me?.user.steamId) {
				const flair = await api.get<FlairMine>("/api/flair/mine");
				queryClient.setQueryData(FLAIR_QUERY_KEY, flair);
				setReadFlair(me.user.steamId, flair.equipped);
			}
		},
		// One after another, so the last pick always wins.
		scope: { id: "wardrobe-equip" },
	});
}
