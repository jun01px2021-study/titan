"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SettingsResponse } from "@/components/core/types";
import { useT } from "@/i18n/provider";
import { ApiError, api } from "@/lib/api-client";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";

export const SETTINGS_QUERY_KEY = ["core", "settings"] as const;

export function useSettings() {
	return useQuery({
		queryFn: () => api.get<SettingsResponse>("/api/core/settings"),
		queryKey: SETTINGS_QUERY_KEY,
	});
}

export const errorMessage = (error: unknown): string =>
	error instanceof ApiError || error instanceof Error
		? error.message
		: "Something went wrong";

type Section = "general" | "customization" | "game" | "privacy" | "plus";

/** PATCH /api/core/settings/<section>, toast on success/failure, refresh settings + me. */
export function useSaveSettings(section: Section, { silent = false } = {}) {
	const t = useT();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: Record<string, unknown>) =>
			api.patch<{ ok: true }>(`/api/core/settings/${section}`, body),
		onError: (error) => {
			toast.error(errorMessage(error));
			queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
		},
		onSuccess: async () => {
			if (!silent) {
				toast.success(t("Settings saved"));
			}
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY }),
				queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
			]);
		},
	});
}
