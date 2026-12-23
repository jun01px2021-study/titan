"use client";

import type {
	WardrobeEquip,
	WardrobeEquipResult,
	WardrobeResponse,
} from "@hype/contracts/wardrobe";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { WARDROBE_KEY } from "@/components/commerce/use-site-shop";
import { errorMessage } from "@/components/core/use-settings";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/**
 * Wear a Wardrobe item, or take one off with a null `itemId`. The figure that
 * wears it stands on the profile and the podiums, so a saved change refreshes
 * the whole page, as a profile item's does (components/flair/use-my-flair.ts).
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
		},
		// One after another, so the last pick always wins.
		scope: { id: "wardrobe-equip" },
	});
}
