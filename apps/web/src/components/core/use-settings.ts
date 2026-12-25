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

/** The settings with what was just saved in them, until they are read again. */
export function withSaved(
	data: SettingsResponse,
	section: Section,
	body: Record<string, unknown>
): SettingsResponse {
	const old: object = data[section];
	// The time zone is the one field that is sent under another name.
	const saved =
		"timezoneFixed" in body
			? { ...body, timezoneAuto: !body.timezoneFixed }
			: body;
	const known = Object.entries(saved).filter(([key]) => key in old);
	return { ...data, [section]: { ...old, ...Object.fromEntries(known) } };
}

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
		onSuccess: (_result, body) => {
			if (!silent) {
				toast.success(t("Settings saved"));
			}
			queryClient.setQueryData<SettingsResponse>(
				SETTINGS_QUERY_KEY,
				(old) => old && withSaved(old, section, body)
			);
			queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
			queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
		},
	});
}
