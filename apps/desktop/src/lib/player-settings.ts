// The settings of the player's titan.tf account that the window itself reads
// and saves (the chat prefix, others' flair), as the website does. Theme,
// auto-update and launch options go through Rust (account-settings.ts).
import {
	fetchWithTimeout,
	MUTATION_TIMEOUT_MS,
	parseApiResponse,
} from "@hype/contracts/http-client";
import {
	IDEMPOTENCY_HEADER,
	newIdempotencyKey,
} from "@hype/contracts/idempotency";
import type {
	PlayerSettingsPatch,
	PlayerSettingsResponse,
} from "@hype/contracts/player-settings";

import { launcherFetch } from "../site/platform";

const PATH = "/api/core/player-settings";

export const readPlayerSettings = async () =>
	parseApiResponse<PlayerSettingsResponse>(await launcherFetch(PATH));

/** Send only the keys that change; answers all settings after the write. */
export const savePlayerSettings = async (patch: PlayerSettingsPatch) =>
	parseApiResponse<PlayerSettingsResponse>(
		await fetchWithTimeout(
			launcherFetch,
			PATH,
			{
				body: JSON.stringify(patch),
				headers: { [IDEMPOTENCY_HEADER]: newIdempotencyKey() },
				method: "PATCH",
			},
			MUTATION_TIMEOUT_MS
		)
	);
