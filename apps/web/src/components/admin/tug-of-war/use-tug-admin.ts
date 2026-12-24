"use client";

import type {
	TugAdmin,
	TugStartInput,
	TugStopInput,
} from "@hype/contracts/tug-of-war";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

const PATH = "/api/tug-of-war/admin";
const KEY = ["admin", "tug-of-war"] as const;

export const useTugAdmin = () =>
	useQuery({ queryFn: () => api.get<TugAdmin>(PATH), queryKey: KEY });

function useAction<T extends object>(path: string, done: string) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (body: T) =>
			api.post<TugAdmin>(`${PATH}${path}`, body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: async (error) => {
			attempt.settle(error);
			toastError(error);
			await queryClient.invalidateQueries({ queryKey: KEY });
		},
		onSuccess: (state) => {
			attempt.reset();
			queryClient.setQueryData(KEY, state);
			toast.success(done);
		},
	});
}

export const useStartTug = () =>
	useAction<TugStartInput>("/start", "The event is on.");
export const useEndTug = () =>
	useAction<TugStopInput>("/end", "Ended. The result is in in two minutes.");
export const useCancelTug = () =>
	useAction<TugStopInput>("/cancel", "The event is called off.");
