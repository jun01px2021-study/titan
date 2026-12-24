// "Interested" (#1922) ends when the player joins or leaves a server. Called
// by the game's session events (services/game/core/session.ts), so it needs
// the model alone.
import { ServerInterestModel } from "@hype/db";

/**
 * Ends all of a player's interest from before `at`, when they joined or left.
 * An event the game server sends late does not end what they pressed since.
 */
export async function endInterest(steamId: string, at: Date): Promise<void> {
	await ServerInterestModel.deleteMany({ createdAt: { $lte: at }, steamId });
}
