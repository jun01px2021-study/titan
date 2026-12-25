"use client";

import type { HelpersOverview } from "@hype/contracts/helpers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { UserHit } from "@/components/core/types";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

export type Helpers = HelpersOverview<UserHit>;

const KEY = ["core", "helpers"] as const;

/** Your helper level, whom you thanked and whether you still can (#178). */
export function useHelpers({
	enabled = true,
	initialData,
}: {
	enabled?: boolean;
	initialData?: Helpers;
}) {
	return useQuery({
		enabled,
		initialData,
		queryFn: () => api.get<Helpers>("/api/core/helpers"),
		queryKey: KEY,
		staleTime: 300_000,
	});
}

/** Say that a player helped you: the help page and the profile menu. */
export function useThankHelper() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ steamId }: { name: string; steamId: string }) =>
			api.post<Helpers>("/api/core/helpers", { steamId }),
		onError: (error) =>
			toast.error(errorMessage(error, "The thanks was not saved. Try again.")),
		// The question has closed by now: say that it runs (#1533).
		onMutate: ({ steamId }) => {
			toast.loading("Saving your thanks", { id: `thank-${steamId}` });
		},
		onSettled: (_data, _error, { steamId }) => {
			toast.dismiss(`thank-${steamId}`);
		},
		onSuccess: (data, { name }) => {
			queryClient.setQueryData(KEY, data);
			toast.success(`You thanked ${name} for helping you.`);
		},
	});
}
