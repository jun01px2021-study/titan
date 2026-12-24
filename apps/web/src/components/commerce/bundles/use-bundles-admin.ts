"use client";

import type {
	AdminBundles,
	BundleInput,
	BundleItemSearch,
} from "@hype/contracts/shop-bundles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { toastError } from "../use-api-error";

/** Staff API of the bundles (root); every write answers with all of them. */
const ADMIN_API = "/api/commerce/admin/bundles";
const ADMIN_KEY = ["commerce", "admin", "bundles"] as const;

export const useAdminBundles = () =>
	useQuery({
		queryFn: () => api.get<AdminBundles>(ADMIN_API),
		queryKey: ADMIN_KEY,
	});

/** Save a bundle; `id` null makes a new one. */
export function useSaveBundle(id: string | null) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (input: BundleInput) => {
			const init = { idempotencyKey: attempt.keyFor({ id, input }) };
			return id === null
				? api.post<AdminBundles>(ADMIN_API, input, init)
				: api.put<AdminBundles>(`${ADMIN_API}/${id}`, input, init);
		},
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: (view, { name }) => {
			attempt.reset();
			queryClient.setQueryData(ADMIN_KEY, view);
			// The shelves, the bundle's page and its items' windows.
			queryClient.invalidateQueries({ queryKey: ["commerce", "shop"] });
			queryClient.invalidateQueries({ queryKey: ["commerce", "item"] });
			toast.success(id === null ? `${name} made` : `${name} saved`);
		},
	});
}

/** Items a bundle can hold (3+ characters of the name). */
export const useBundleItemSearch = (q: string) =>
	useQuery({
		enabled: q.length >= 3,
		queryFn: () => api.get<BundleItemSearch>(`${ADMIN_API}/items`, { q }),
		queryKey: [...ADMIN_KEY, "items", q],
		staleTime: 30_000,
	});
