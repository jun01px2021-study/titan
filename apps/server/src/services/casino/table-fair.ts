// The fair record of a table round (#848): the result is drawn with the round,
// before anybody bets, and its hash is shown at once. The seed and the result
// come out when the round is over, so the hash can be worked out again. The
// format is the one of the Super Jackpot. A game can also work its result out of
// the seeds (crash), so nobody has a hand in it.
import { createHash } from "node:crypto";
import { randomHex, randomInt } from "@hype/db/lib/fair";

export interface FairRecord {
	hash: string;
	publicSeed: string;
	result: string;
	serverSeed: string;
}

export const tableHash = (
	serverSeed: string,
	publicSeed: string,
	number: number,
	result: string
): string =>
	createHash("sha256")
		.update(`${serverSeed}-${publicSeed}-${number}-${result}`)
		.digest("hex");

/**
 * Seeds and hash for `outcome`, the result of round `number`, or what makes the
 * result out of the new seeds.
 */
export function newFairRecord(
	number: number,
	outcome: string | ((serverSeed: string, publicSeed: string) => string)
): FairRecord {
	const serverSeed = randomHex(16);
	const publicSeed = Array.from({ length: 5 }, () =>
		String(randomInt(1, 100)).padStart(2, "0")
	).join("");
	const result =
		typeof outcome === "string" ? outcome : outcome(serverSeed, publicSeed);
	return {
		hash: tableHash(serverSeed, publicSeed, number, result),
		publicSeed,
		result,
		serverSeed,
	};
}
