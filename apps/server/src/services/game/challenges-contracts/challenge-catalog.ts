// `GET /challenges/catalog`: the enabled challenge categories, and the sets
// with a step to play (#2000).
import { contractWords } from "@hype/contracts/law-words";
import { compareStepNames } from "@hype/contracts/step-order";
import { ChallengeCategoryModel, ChallengeSetModel } from "@hype/db";
import type { ChallengeCatalog } from "@hype/game-contract";

import { playableSetIds } from "../../challenges/campaign-steps";
import { type GemGate, needsGems } from "../../challenges/rules";
import { opensSoon } from "../../challenges/season-preview";

let catalogCache: { at: number; body: ChallengeCatalog } | null = null;
const CATALOG_TTL_MS = 60_000;

export function clearCatalogCache(): void {
	catalogCache = null;
}

/** The words of a set, with its price while it is unlocked with gems (#190). */
function setWords(set: GemGate & { description?: string | null }, now: Date) {
	const words = contractWords(set.description ?? "");
	if (!needsGems(set, now)) {
		return words;
	}
	const price = `Unlock it on titan.tf for ${(set.gemPrice ?? 0).toLocaleString("en-US")} gems.`;
	return words ? `${words} ${price}` : price;
}

/** Enabled categories and sets (legacy menu.sp category/set queries). */
export async function challengeCatalog(): Promise<ChallengeCatalog> {
	if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) {
		return catalogCache.body;
	}
	const now = new Date();
	const [categories, enabled] = await Promise.all([
		ChallengeCategoryModel.find(
			{ enabled: true },
			{ description: 1, name: 1 }
		).lean(),
		ChallengeSetModel.find(
			// Nobody can start the one for new players (#2089): it is not listed.
			{ enabled: true, newPlayersOnly: { $ne: true } },
			{
				categoryId: 1,
				description: 1,
				freeAt: 1,
				gemPrice: 1,
				name: 1,
				seasonKey: 1,
				unlockAt: 1,
			}
		).lean(),
	]);
	const playable = await playableSetIds(enabled.map((s) => s._id));
	const sets = enabled.filter((s) => playable.has(String(s._id)));
	const byName = <T extends { _id: unknown; name: string }>(a: T, b: T) =>
		a.name.localeCompare(b.name) || String(a._id).localeCompare(String(b._id));
	const byReading = (a: (typeof sets)[number], b: (typeof sets)[number]) =>
		compareStepNames(a.name, b.name) ||
		String(a._id).localeCompare(String(b._id));
	const body: ChallengeCatalog = {
		categories: categories.sort(byName).map((c) => ({
			description: contractWords(c.description ?? ""),
			id: String(c._id),
			name: contractWords(c.name),
		})),
		// "Ep 2" before "Ep 10".
		sets: sets.sort(byReading).map((s) => ({
			categoryId: String(s.categoryId),
			description: setWords(s, now),
			id: String(s._id),
			name: s.name,
			...(s.unlockAt && opensSoon(s, now)
				? { unlockAt: Math.floor(s.unlockAt.getTime() / 1000) }
				: {}),
		})),
	};
	catalogCache = { at: Date.now(), body };
	return body;
}
