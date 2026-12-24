// "Write it for me" of the Item Designer (#1176): one idea in, what the open
// draft is filled with out. Nothing is saved, submitted or published here; the
// only thing kept is the number of tries.
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import {
	ASSIST_PER_DAY,
	type AssistFill,
	type AssistRequest,
} from "@hype/contracts/workshop-assist";
import { designerKind } from "@hype/contracts/workshop-designer";

import { hitMongo } from "../../lib/rate-limit";
import { answerSchema, checkedFill } from "./assist-checks";
import { AssistError } from "./assist-errors";
import { ideaMessage, systemPrompt } from "./assist-prompt";
import { type AssistConfig, askModel, assistConfig } from "./assist-provider";

export const ASSIST_TOTAL_KEY = "workshop.assist.total";
const DAY_MS = 86_400_000;

export const assistEnabled = (): boolean => assistConfig() !== null;

/** The settings, or the "turned off" error. */
export function requireAssist(): AssistConfig {
	const config = assistConfig();
	if (!config) {
		throw new AssistError("ASSIST_OFF");
	}
	return config;
}

/** One more try of the whole site; throws once the day's tries are used. */
async function countForTheDay(): Promise<void> {
	const { count, resetAt } = await hitMongo(ASSIST_TOTAL_KEY, DAY_MS);
	if (count > ASSIST_PER_DAY) {
		const seconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
		throw new AssistError("ASSIST_DAY_LIMIT", { retryAfterSeconds: seconds });
	}
}

export async function writeForMe({
	kind: kindId,
	prompt,
}: AssistRequest): Promise<AssistFill> {
	const config = requireAssist();
	// Refused before it is sent anywhere or counts for the day.
	if (findBlockedWord(prompt)) {
		throw new AssistError("ASSIST_REFUSED");
	}
	await countForTheDay();
	const kind = designerKind(kindId);
	const answer = await askModel(config, {
		schema: answerSchema(kind),
		system: systemPrompt(kind),
		user: ideaMessage(prompt),
	});
	return checkedFill(kind, answer);
}
