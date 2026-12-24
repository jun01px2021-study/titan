// Start, restart and stop for the people who run a sponsored server
// (titantf/titan#672), through the same proxy and rules as staff
// (../hosts.ts): the panel's key stays on the server, and with players on it a
// stop needs a reason. What the machine or our setup says in its own words is
// for staff, so these answers say it in general words.
import type {
	SponsoredMachine,
	SponsoredPowerAction,
} from "@hype/contracts/sponsored-server-panel";
import type { HostChange } from "@hype/contracts/staff-server-hosts";

import { HttpError, isDomainError } from "../../../lib/errors";
import {
	HOST_NOT_CONNECTED,
	HOST_READ_ONLY,
	hostStatus,
	setPower,
} from "../hosts";
import { HOST_REFUSED, HOST_UNREACHABLE } from "../hosts/client";
import type { SponsorLog } from "./changes";

const WORDS = new Map<string, string>([
	[
		HOST_NOT_CONNECTED.code,
		"This server cannot be started or stopped from the site yet. Open a ticket and staff do it.",
	],
	[
		HOST_READ_ONLY.code,
		"Starting and stopping is not switched on for this server yet. Open a ticket and staff do it.",
	],
	[
		HOST_REFUSED.code,
		"The server's machine refused this. Try again, or open a ticket.",
	],
	[
		HOST_UNREACHABLE.code,
		"The server's machine did not answer. Look at the status before you try again.",
	],
]);

const NOT_NOW: SponsoredMachine = {
	canPower: false,
	connection: "unreachable",
	playersOnline: null,
	state: null,
	stats: null,
};

export async function sponsoredMachine(
	serverId: string
): Promise<SponsoredMachine> {
	try {
		const { host, playersOnline, state, stats } = await hostStatus(serverId);
		return {
			canPower: host.writes,
			connection: "ready",
			playersOnline,
			state,
			stats,
		};
	} catch (error) {
		if (isDomainError(error) && error.code === HOST_NOT_CONNECTED.code) {
			return { ...NOT_NOW, connection: "none" };
		}
		if (isDomainError(error) && WORDS.has(error.code)) {
			return NOT_NOW;
		}
		throw error;
	}
}

export async function sponsoredPower(
	serverId: string,
	input: { action: SponsoredPowerAction; force: boolean; reason: string },
	log: SponsorLog
): Promise<HostChange> {
	try {
		return await setPower(serverId, input, (text) => log(text));
	} catch (error) {
		const words = isDomainError(error) ? WORDS.get(error.code) : undefined;
		if (isDomainError(error) && words) {
			// biome-ignore lint/style/useErrorCause: the cause holds the machine's own words, which are for staff
			throw new HttpError(
				error.code === HOST_UNREACHABLE.code ? 502 : 409,
				error.code,
				words
			);
		}
		throw error;
	}
}
