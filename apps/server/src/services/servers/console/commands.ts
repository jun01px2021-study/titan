// A command sent from the live console (titantf/titan#1748): checked here, not
// only in the browser, then put in the same queue as the RCON page's. The
// line shows up in the console with who sent it; its answer follows when the
// server has run it (./answer.ts).
import {
	type ConsoleAccess,
	consoleCommandProblem,
	consoleCommandWarning,
	isConsoleJob,
} from "@hype/contracts/server-console";
import { redactRcon } from "@hype/contracts/staff-rcon";
import { GameServerModel } from "@hype/db";

import { AdminError } from "../../admin/errors";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { queueRconCommand } from "../game";
import { serverLabel } from "../live";
import { addConsoleLines } from "./store";

export async function sendConsoleCommand(
	actor: StaffActor,
	access: ConsoleAccess,
	input: { command: string; confirmed: boolean; serverId: string }
): Promise<{ id: string }> {
	const command = input.command.trim();
	const problem = consoleCommandProblem(command);
	if (problem) {
		throw new AdminError(400, "COMMAND_REFUSED", problem);
	}
	if (access.commands !== "all" && !isConsoleJob(command)) {
		throw new AdminError(
			403,
			"COMMAND_NOT_ALLOWED",
			"Your staff role can only send the common commands: say, kick, change map, reload a plugin, run a config and status."
		);
	}
	const server = await GameServerModel.findById(input.serverId)
		.select("legacyId")
		.lean();
	if (!server) {
		throw new AdminError(404, "NOT_FOUND", "Server not found");
	}
	const warning = consoleCommandWarning(command);
	if (warning && !input.confirmed) {
		throw new AdminError(409, "CONFIRM_NEEDED", warning);
	}
	const queued = await queueRconCommand({
		command,
		issuerSteamId: actor.steamId,
		issuerUserId: actor.id,
		serverId: input.serverId,
	});
	await logStaffAction(
		actor,
		`ran console command "${redactRcon(command)}" on Server #${serverLabel(server)}`,
		{ hostname: "RCON" }
	);
	await addConsoleLines(input.serverId, [
		{ by: actor.name, text: `> ${redactRcon(command)}` },
	]);
	return { id: String(queued._id) };
}
