// What the state of a new map is called, and in which colour: for the whole
// map, for one step and for one server. Pure, unit-tested.
import type {
	MapAdd,
	MapAddServerState,
	MapAddState,
} from "@hype/contracts/staff-map-adds";

import type { Tone } from "@/components/admin/kit/status-pill";

interface StateText {
	label: string;
	tone: Tone;
}

export const STEP_STATE: Record<MapAddState, StateText> = {
	done: { label: "Done", tone: "good" },
	failed: { label: "Failed", tone: "bad" },
	pending: { label: "Not yet", tone: "neutral" },
	running: { label: "Working", tone: "accent" },
	skipped: { label: "Not needed", tone: "neutral" },
	waiting: { label: "Waiting", tone: "wait" },
};

export const SERVER_STATE: Record<MapAddServerState, StateText> = {
	done: { label: "Has the map", tone: "good" },
	failed: { label: "Failed", tone: "bad" },
	offline: { label: "Gets it when it is played", tone: "neutral" },
	pending: { label: "Not yet", tone: "neutral" },
	waiting: { label: "Waiting", tone: "wait" },
};

type Progress = Pick<MapAdd, "open" | "servers" | "source" | "steps">;

/** The API has the add, but not all of its files yet (or never got them). */
export const filesMissing = ({ open, source, steps }: Progress): boolean =>
	source === "upload" &&
	!open &&
	steps.every((step) => step.state === "pending");

/** Every step is through: there is nothing left to stop. */
export const isAdded = ({ steps }: Pick<MapAdd, "steps">): boolean =>
	steps.every(({ state }) => state === "done" || state === "skipped");

/** What an add that is stopped now leaves behind. */
export function stopText({ steps }: Pick<MapAdd, "steps">): string {
	const did = new Set(
		steps.filter(({ state }) => state === "done").map(({ id }) => id)
	);
	const stays = [
		did.has("store") ? "the files on the download storage" : "",
		did.has("record") ? "its name in the map list" : "",
		did.has("pools") ? "its place in the pools" : "",
	].filter(Boolean);
	return stays.length > 0
		? `It leaves this list and nothing more is done. What is done already stays: ${stays.join(", ")}.`
		: "It leaves this list and its files are deleted. No server got the map.";
}

/** The step that failed or waits; null when none does. */
export const stuckStep = ({ steps }: Pick<MapAdd, "steps">) =>
	steps.find((step) => step.state === "failed") ??
	steps.find((step) => step.state === "waiting") ??
	null;

/** One word or two for the whole map. */
export function addState(add: Progress): StateText {
	if (filesMissing(add)) {
		return { label: "Files not here yet", tone: "neutral" };
	}
	const stuck = stuckStep(add);
	const badServer = add.servers.some((server) => server.state === "failed");
	if (stuck?.state === "failed" || badServer) {
		return add.open
			? { label: "Trying again", tone: "wait" }
			: { label: "Failed", tone: "bad" };
	}
	if (stuck) {
		return { label: "Waiting", tone: "wait" };
	}
	if (add.open) {
		return { label: "Working", tone: "accent" };
	}
	return isAdded(add)
		? { label: "Done", tone: "good" }
		: { label: "Stopped", tone: "neutral" };
}

/** Staff should look at it: something failed or waits. */
export const needsLook = (add: Progress & Pick<MapAdd, "canRetry">): boolean =>
	add.canRetry ||
	stuckStep(add) !== null ||
	add.servers.some((server) => server.state === "failed");

/** How many steps and servers are through. */
export function doneCounts({ servers, steps }: Progress): {
	servers: number;
	steps: number;
} {
	return {
		servers: servers.filter(({ state }) => state === "done").length,
		steps: steps.filter(({ state }) => state === "done" || state === "skipped")
			.length,
	};
}
