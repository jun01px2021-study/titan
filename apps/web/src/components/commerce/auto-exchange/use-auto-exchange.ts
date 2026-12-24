"use client";

import type {
	AutoExchangeRequest,
	AutoExchangeView,
} from "@hype/contracts/auto-exchange";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { toastError } from "../use-api-error";

const PATH = "/api/commerce/exchange/auto";
const KEY = ["commerce", "auto-exchange"] as const;

export function useAutoExchange() {
	return useQuery({
		queryFn: () => api.get<AutoExchangeView>(PATH),
		queryKey: KEY,
		refetchInterval: livePoll<AutoExchangeView>((data) =>
			data?.setting?.status === "on" ? 60_000 : false
		),
	});
}

export function useSaveAutoExchange(onSaved?: () => void) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: AutoExchangeRequest) =>
			api.put<AutoExchangeView>(PATH, body),
		onError: (error) => {
			toastError(error);
			// A changed rate: show the new one.
			queryClient.invalidateQueries({ queryKey: KEY });
		},
		onSuccess: (view, body) => {
			queryClient.setQueryData(KEY, view);
			toast.success(
				body.on ? "Automatic exchange is on" : "Automatic exchange is off"
			);
			onSaved?.();
		},
	});
}
