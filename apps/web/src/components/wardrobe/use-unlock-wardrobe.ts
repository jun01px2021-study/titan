"use client";

import type {
	WardrobeItemDto,
	WardrobeResponse,
	WardrobeUnlockResult,
} from "@hype/contracts/wardrobe";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toastError } from "@/components/commerce/use-api-error";
import { WARDROBE_KEY } from "@/components/commerce/use-site-shop";
import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

/** Buys a Wardrobe item with credits: on the Cosmetics part and in the
 * Loadout's pickers. A second try of the same purchase is never paid twice. */
export function useUnlockWardrobe() {
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const attempts = useAttemptKeys();
	const refresh = () =>
		Promise.all([
			invalidateMe(),
			queryClient.invalidateQueries({ queryKey: WARDROBE_KEY }),
		]);
	return useMutation({
		meta: { refreshed: true },
		mutationFn: (item: Pick<WardrobeItemDto, "id" | "name">) =>
			api.post<WardrobeUnlockResult>(
				`/api/wardrobe/${encodeURIComponent(item.id)}/unlock`,
				undefined,
				{ idempotencyKey: attempts.keyFor(`unlock:${item.id}`) }
			),
		onError: (e, item) => {
			attempts.settle(`unlock:${item.id}`, e);
			toastError(e);
			refresh();
		},
		onSuccess: (res, item) => {
			attempts.done(`unlock:${item.id}`);
			queryClient.setQueriesData<WardrobeResponse>(
				{ queryKey: WARDROBE_KEY },
				(old) =>
					old?.owned
						? {
								...old,
								goal: old.goal === res.itemId ? null : old.goal,
								owned: [...new Set([...old.owned, res.itemId])],
							}
						: old
			);
			toast.success(`${item.name} unlocked. It's yours.`);
			refresh();
		},
	});
}
