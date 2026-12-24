"use client";

// The calls of the Art page (#301): the player's pieces, and the finish.
import type {
	ArtFinishResult,
	ArtProgress,
	ArtState,
} from "@hype/contracts/art-pieces";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
	INVENTORY_KEY,
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";

/** Under the inventory key: every inventory change refreshes the page too. */
const ART_KEY = [...INVENTORY_KEY, "art"] as const;

export const useArt = (signedIn: boolean) =>
	useQuery({
		enabled: signedIn,
		queryFn: () => api.get<ArtState>("/api/inventory/art"),
		queryKey: ART_KEY,
	});

/**
 * One finish. It sends how often the page says the artwork was finished, so a
 * second press of the same one makes nothing more.
 */
export function useFinishArt(onDone: (result: ArtFinishResult) => void) {
	const queryClient = useQueryClient();
	const invalidate = useInvalidateInventory();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: ({ finished, id }: Pick<ArtProgress, "finished" | "id">) =>
			api.post<ArtFinishResult>(
				`/api/inventory/art/${encodeURIComponent(id)}/finish`,
				{ finished },
				{ idempotencyKey: attempt.keyFor({ finished, id }) }
			),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			invalidate();
		},
		onSuccess: (result) => {
			attempt.reset();
			const { finished, id, pieces } = result;
			queryClient.setQueryData<ArtState>(ART_KEY, (state) =>
				state
					? {
							artworks: state.artworks.map((row) =>
								row.id === id ? { finished, id, pieces } : row
							),
						}
					: state
			);
			onDone(result);
			invalidate();
		},
	});
}
