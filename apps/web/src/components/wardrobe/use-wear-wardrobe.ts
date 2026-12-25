"use client";

import type { FlairMine } from "@hype/contracts/flair";
import { isPoseKind } from "@hype/contracts/poses";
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
 * An Unusual goes on their avatar with the flair, so that is read again too. A
 * pose is drawn into it: the page does that when `Me` says so (flair/
 * avatar-redraw.tsx, #1969), and a player with a Steam picture is asked once.
 */
export function useWearWardrobe() {
	const queryClient = useQueryClient();
	const router = useRouter();
	return useMutation({
		mutationFn: (body: WardrobeEquip) =>
			api.put<WardrobeEquipResult>("/api/wardrobe/equip", body),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async ({ equipped }, { itemId, kind }) => {
			// A read that started before the save must not land after it.
			await queryClient.cancelQueries({ queryKey: WARDROBE_KEY });
			queryClient.setQueriesData<WardrobeResponse>(
				{ queryKey: WARDROBE_KEY },
				(old) => (old?.owned ? { ...old, equipped } : old)
			);
			queryClient.invalidateQueries();
			router.refresh();
			const me = queryClient.getQueryData<Me | null>(ME_QUERY_KEY);
			const steamId = me?.user.steamId;
			if (steamId) {
				if (itemId && isPoseKind(kind)) {
					import("@/components/flair/pose-question")
						.then(({ askFor3dAvatar }) =>
							askFor3dAvatar(queryClient, steamId, () => router.refresh())
						)
						// Only a question: the pose is on without it.
						.catch(() => undefined);
				}
				api
					.get<FlairMine>("/api/flair/mine")
					.then((flair) => {
						queryClient.setQueryData(FLAIR_QUERY_KEY, flair);
						setReadFlair(steamId, flair.equipped);
					})
					// It is worn already: the next page view reads it.
					.catch(() => undefined);
			}
		},
		// One after another, so the last pick always wins.
		scope: { id: "wardrobe-equip" },
	});
}
