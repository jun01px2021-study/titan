// Test setup for suites that place withdrawals but test something else: no
// minimums, a daily limit nobody reaches, and a Steam that bans nobody.
// Import it only after the file has set `DATABASE_URL`, like the services.
import { WITHDRAWAL_SETTINGS_KEY, WithdrawalSettingsModel } from "@hype/db";

import { setSteamBanReader } from "../steam-bans";

/** Steam's GetPlayerBans answer for an account it lets trade. */
export const cleanSteamAnswer = (steamId: string) => ({
	players: [{ CommunityBanned: false, EconomyBan: "none", SteamId: steamId }],
});

export async function openWithdrawals(): Promise<void> {
	setSteamBanReader((steamId) => Promise.resolve(cleanSteamAnswer(steamId)));
	await WithdrawalSettingsModel.updateOne(
		{ key: WITHDRAWAL_SETTINGS_KEY },
		{
			$set: {
				dailyMax: 1000,
				dailyPerLevel: 0,
				dailyPerReputation: 0,
				dailyRefined: 1000,
				minAccountDays: 0,
				minLevel: 0,
				minPlayHours: 0,
				minReputation: -1000,
			},
		},
		{ upsert: true }
	);
}
