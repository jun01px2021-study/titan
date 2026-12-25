"use client";

// The hire page's reads and writes (#1758). The server holds the gems and the
// clock; the page only asks and shows.
import type {
	HireAskInput,
	HireBoard,
	HireJobView,
	HireMine,
	HireOfferInput,
	HireOfferView,
} from "@hype/contracts/hire";
import {
	type QueryKey,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { toastError } from "@/components/commerce/use-api-error";
import { ApiError, api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { ECONOMY_QUERY_KEYS, livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

const HIRE_KEY = ["hire"] as const;
/** A question or a job is open: the other player may act any second. */
const BUSY_POLL_MS = 4000;
const CALM_POLL_MS = 25_000;

export function useHireBoard(initial: HireBoard) {
	return useQuery({
		initialData: initial,
		queryFn: () => api.get<HireBoard>("/api/hire"),
		queryKey: [...HIRE_KEY, "board"],
		refetchInterval: livePoll<HireBoard>(() => CALM_POLL_MS),
	});
}

/** My offer, questions, job and history; null while signed out. */
export function useHireMine(initial: HireMine | null) {
	return useQuery({
		enabled: initial !== null,
		initialData: initial ?? undefined,
		queryFn: () => api.get<HireMine>("/api/hire/mine"),
		queryKey: [...HIRE_KEY, "mine"],
		refetchInterval: livePoll<HireMine>((mine) =>
			mine?.job || mine?.asks.length ? BUSY_POLL_MS : CALM_POLL_MS
		),
	});
}

/** What the server answers: the offer, or the job, as it is now. */
type HireAnswer = { job: HireJobView } | { offer: HireOfferView | null };

/** My side of the page with the server's answer in it, before the reload. */
export function withAnswer(mine: HireMine, answer: HireAnswer): HireMine {
	if ("offer" in answer) {
		return { ...mine, offer: answer.offer };
	}
	const { job } = answer;
	const others = {
		...mine,
		asks: mine.asks.filter(({ id }) => id !== job.id),
		job: mine.job?.id === job.id ? null : mine.job,
	};
	if (job.endedAt === null) {
		return job.status === "asked"
			? { ...others, asks: [job, ...others.asks] }
			: { ...others, job };
	}
	return job.status === "done"
		? { ...others, history: [job, ...others.history] }
		: others;
}

/** The server says who is short of gems, which the shared text does not. */
function hireError(error: unknown) {
	if (error instanceof ApiError && error.code === "INSUFFICIENT_FUNDS") {
		toast.error(error.message);
		return;
	}
	toastError(error);
}

function useHireAction<Body>(
	send: (body: Body, idempotencyKey: string) => Promise<HireAnswer>,
	done: (body: Body) => string,
	touches: readonly QueryKey[] = [],
	/** Runs with the message. */
	after?: () => void
) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (body: Body) => send(body, attempt.keyFor(body)),
		onError: (error) => {
			attempt.settle(error);
			hireError(error);
		},
		// After a refusal too: the offer or the job is not what the page shows.
		onSettled: () => {
			for (const queryKey of [HIRE_KEY, ...touches]) {
				queryClient.invalidateQueries({ queryKey });
			}
		},
		onSuccess: (answer, body) => {
			attempt.reset();
			queryClient.setQueryData<HireMine>(
				[...HIRE_KEY, "mine"],
				(mine) => mine && withAnswer(mine, answer)
			);
			toast.success(done(body));
			after?.();
		},
	});
}

export const useSaveOffer = (onSaved: () => void) =>
	useHireAction<HireOfferInput>(
		(body, idempotencyKey) =>
			api.post("/api/hire/offer", body, { idempotencyKey }),
		() => "Your offer is up.",
		[],
		onSaved
	);

export const useCloseOffer = () =>
	useHireAction<void>(
		(_body, idempotencyKey) =>
			api.delete("/api/hire/offer", undefined, { idempotencyKey }),
		() => "Your offer is down."
	);

export const useAsk = (onAsked: () => void) =>
	useHireAction<HireAskInput>(
		(body, idempotencyKey) =>
			api.post("/api/hire/ask", body, { idempotencyKey }),
		() => "Asked. They have 2 minutes to answer.",
		[],
		onAsked
	);

export const useAnswer = (jobId: string) =>
	useHireAction<{ accept: boolean }>(
		(body, idempotencyKey) =>
			api.post(`/api/hire/jobs/${jobId}/answer`, body, { idempotencyKey }),
		({ accept }) =>
			accept
				? "Accepted. Go to your places on the Idle server."
				: "Declined. No gems moved.",
		ECONOMY_QUERY_KEYS
	);

/** Ends my job early, or takes my unanswered question back. */
export const useEndJob = (jobId: string, done: string) =>
	useHireAction<void>(
		(_body, idempotencyKey) =>
			api.post(`/api/hire/jobs/${jobId}/end`, undefined, { idempotencyKey }),
		() => done,
		ECONOMY_QUERY_KEYS
	);
