"use client";

import type { TwoStepChanged, TwoStepStatus } from "@hype/contracts/two-step";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { useInvalidateMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { TWO_STEP_API } from "./passkey-browser";
import { twoStepErrorMessage } from "./prompt-state";

const TWO_STEP_KEY = ["core", "two-step"] as const;

/** What the signed-in staff account has set up. */
export const useTwoStep = () =>
	useQuery({
		queryFn: () => api.get<TwoStepStatus>(TWO_STEP_API),
		queryKey: TWO_STEP_KEY,
	});

/**
 * One change of the second step (add, remove, new codes). The answer holds
 * the new status; the menu, the banner and the server's pages follow it. A
 * refusal says why, and the status is read again.
 */
export function useTwoStepChange<T = void>(
	change: (input: T) => Promise<TwoStepChanged>,
	onChanged?: (changed: TwoStepChanged, input: T) => void
) {
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const router = useRouter();
	return useMutation({
		mutationFn: change,
		onError: (error) => {
			toast.error(twoStepErrorMessage(error));
			queryClient
				.invalidateQueries({ queryKey: TWO_STEP_KEY })
				.catch(() => undefined);
		},
		onSuccess: (changed, input) => {
			queryClient.setQueryData(TWO_STEP_KEY, changed.status);
			invalidateMe().catch(() => undefined);
			router.refresh();
			onChanged?.(changed, input);
		},
	});
}
