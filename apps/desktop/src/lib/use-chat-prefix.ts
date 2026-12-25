// The player's chat prefix (#814): what shows in front of their name in game
// chat. It lives on the titan.tf account with their other settings, so the
// website, the game (!prefix) and this launcher change the same choice.
import {
	fetchWithTimeout,
	MUTATION_TIMEOUT_MS,
	parseApiResponse,
} from "@hype/contracts/http-client";
import {
	IDEMPOTENCY_HEADER,
	newIdempotencyKey,
} from "@hype/contracts/idempotency";
import type { PlayerSettingsResponse } from "@hype/contracts/player-settings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { launcherFetch } from "../site/platform";
import type { ChatPrefix } from "./chat-prefix";
import { keys } from "./keys";
import { useAccount } from "./queries";
import { errorMessage } from "./tauri";

const PATH = "/api/core/player-settings";
const FRESH_MS = 60_000;

async function answerOf(response: Response): Promise<ChatPrefix> {
	const { lockedOptions, values } =
		await parseApiResponse<PlayerSettingsResponse>(response);
	return { locked: lockedOptions.chatPrefix ?? [], value: values.chatPrefix };
}

const savePrefix = async (chatPrefix: number) =>
	answerOf(
		await fetchWithTimeout(
			launcherFetch,
			PATH,
			{
				body: JSON.stringify({ chatPrefix }),
				headers: { [IDEMPOTENCY_HEADER]: newIdempotencyKey() },
				method: "PATCH",
			},
			MUTATION_TIMEOUT_MS
		)
	);

/** `prefix` is undefined signed out, and until titan.tf has answered. */
export function useChatPrefix() {
	const client = useQueryClient();
	const account = useAccount().data?.user.id;
	const queryKey = [...keys.chatPrefix, account];
	const { data } = useQuery({
		enabled: account !== undefined,
		queryFn: async () => answerOf(await launcherFetch(PATH)),
		queryKey,
		retry: false,
		staleTime: FRESH_MS,
	});
	const save = useMutation({
		mutationFn: savePrefix,
		onError: (error) => {
			toast.error(errorMessage(error));
			return client.invalidateQueries({ queryKey });
		},
		onSuccess: (saved) => {
			client.setQueryData(queryKey, saved);
			toast.success("Chat prefix saved");
		},
	});
	return {
		pick: (value: string) => save.mutate(Number(value)),
		prefix: account === undefined ? undefined : data,
		saving: save.isPending ? save.variables : undefined,
	};
}
