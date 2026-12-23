import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { GameSettings } from "./game-settings";
import { keys } from "./keys";
import { useCommand } from "./queries";
import { call } from "./tauri";

/** Read again each time the page or the window comes back: TF2 changes them too. */
export const useGameSettings = () =>
	useQuery({
		queryFn: () => call("get_game_settings"),
		queryKey: keys.gameSettings,
		refetchOnWindowFocus: true,
		retry: false,
		staleTime: 0,
	});

/** Both commands answer with every setting, so the page is right at once. */
function useKeep() {
	const client = useQueryClient();
	return (settings: GameSettings) => {
		client.setQueryData(keys.gameSettings, settings);
	};
}

export function useSetGameSetting() {
	const keep = useKeep();
	return useCommand("set_game_setting", [keys.gameSettings], {
		success: (settings) => {
			keep(settings);
			return null;
		},
	});
}

/** `done`: what a toast says once it worked. */
export function useUndoGameSettings(done: string | null = null) {
	const keep = useKeep();
	return useCommand("reset_game_settings", [keys.gameSettings], {
		success: (settings) => {
			keep(settings);
			return done;
		},
	});
}
