// Who may use the live console (titantf/titan#1748). Admins and owners read it
// and send any command that is not refused. Moderators get what an owner
// allowed them: nothing (the default), reading, or reading and the common
// jobs. Players never get here: the routes ask for staff first. The server
// limit of a staff grant always counts on top (services/admin/server-scope).
import type {
	ConsoleAccess,
	ConsoleModAccess,
} from "@hype/contracts/server-console";
import { SERVER_CONSOLE_ACCESS_KEY, ServerConsoleAccessModel } from "@hype/db";
import type { Context } from "hono";

import { type AppEnv, currentUser, HttpError } from "../../../lib/http";

export async function consoleModAccess(): Promise<ConsoleModAccess> {
	const row = await ServerConsoleAccessModel.findOne({
		key: SERVER_CONSOLE_ACCESS_KEY,
	}).lean();
	return (row?.mods as ConsoleModAccess | undefined) ?? "none";
}

export async function setConsoleModAccess(mods: ConsoleModAccess) {
	await ServerConsoleAccessModel.updateOne(
		{ key: SERVER_CONSOLE_ACCESS_KEY },
		{ $set: { mods } },
		{ upsert: true }
	);
}

/** Null: no console for this role. */
export function consoleAccessOf(
	role: string,
	mods: ConsoleModAccess
): ConsoleAccess | null {
	if (role === "admin" || role === "root") {
		return { commands: "all", mods };
	}
	if (role !== "mod" || mods === "none") {
		return null;
	}
	return { commands: mods === "send" ? "jobs" : "none", mods };
}

/** Refuse (403) staff who may not read the console, or not send to it. */
export async function assertConsole(
	c: Context<AppEnv>,
	need: "read" | "send"
): Promise<ConsoleAccess> {
	const access = consoleAccessOf(
		String(currentUser(c).role),
		await consoleModAccess()
	);
	if (!access || (need === "send" && access.commands === "none")) {
		throw new HttpError(
			403,
			"CONSOLE_NOT_ALLOWED",
			"Your staff role can't use the server console. An owner can allow it."
		);
	}
	return access;
}
