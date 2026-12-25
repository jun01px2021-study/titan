// The player's chat prefix (#814): what shows in front of their name in game
// chat. It lives on the titan.tf account with their other settings, so the
// website, the game (!prefix) and this launcher change the same choice.
import type { PlayerSettingsResponse } from "@hype/contracts/player-settings";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { ChatPrefix } from "./chat-prefix";
import { keys } from "./keys";
import { readPlayerSettings, savePlayerSettings } from "./player-settings";
import { useAccount } from "./queries";
import { errorMessage } from "./tauri";

const FRESH_MS = 60_000;

const prefixOf = ({
	lockedOptions,
	values,
}: PlayerSettingsResponse): ChatPrefix => ({
	locked: lockedOptions.chatPrefix ?? [],
	value: values.chatPrefix,
});

/** `prefix` is undefined signed out, and until titan.tf has answered. */
export function useChatPrefix() {
	const client = useQueryClient();
	const account = useAccount().data?.user.id;
	const queryKey = [...keys.chatPrefix, account];
	const { data } = useQuery({
		enabled: account !== undefined,
		queryFn: async () => prefixOf(await readPlayerSettings()),
		queryKey,
		retry: false,
		staleTime: FRESH_MS,
	});
	const save = useMutation({
		mutationFn: async (chatPrefix: number) =>
			prefixOf(await savePlayerSettings({ chatPrefix })),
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
