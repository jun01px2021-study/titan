// The server's answer to a staff command, in its console (titantf/titan#1748).
import { redactRcon } from "@hype/contracts/staff-rcon";
import { type mongoose, RconCommandModel } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { addConsoleLines } from "./store";

const LINE_RE = /\r?\n/;
const ANSWER_LINES = 100;

/**
 * Add the answer of a command that was just answered. Announcements of the
 * website are not staff commands and stay out. Never throws: the answer is
 * stored already, the console is extra.
 */
export async function showRconAnswer(
	serverId: mongoose.Types.ObjectId,
	commandId: string,
	response: string
): Promise<void> {
	try {
		const doc = await RconCommandModel.findById(commandId)
			.select("command issuerJob")
			.lean();
		if (!doc || doc.issuerJob) {
			return;
		}
		const command = redactRcon(doc.command);
		const lines = response.split(LINE_RE).filter((line) => line.trim());
		await addConsoleLines(serverId, [
			{
				text: lines.length
					? `Answer to "${command}":`
					: `"${command}" ran and printed nothing.`,
			},
			...lines.slice(0, ANSWER_LINES).map((text) => ({ text })),
			...(lines.length > ANSWER_LINES
				? [{ text: `… and ${lines.length - ANSWER_LINES} more lines.` }]
				: []),
		]);
	} catch (error) {
		logEvent("warn", { action: "console.answer_failed" }, error);
	}
}
