// The unsaved state of the template editor, and how a server stands with its
// template. Pure, so every rule is covered by a test (template-draft.test.ts).
import {
	type ConfigPart,
	cleanPlugin,
} from "@hype/contracts/staff-server-configs";
import {
	type ServerTemplate,
	type TemplateContent,
	type TemplateServer,
	type TemplateServerState,
	templateProblem,
	templateServerState,
	templateServerText,
} from "@hype/contracts/staff-server-templates";

import type { Tone } from "@/components/admin/kit/status-pill";

import { setPlugin } from "../configs/config-draft";

export type TemplateDraft = TemplateContent;

export const draftOf = ({
	description,
	name,
	packIds,
	plugins,
	poolId,
	settings,
}: ServerTemplate): TemplateDraft => ({
	description,
	name,
	packIds,
	plugins,
	poolId,
	settings,
});

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

/** The fields to send: only what differs from the saved template. */
export function draftChanges(
	draft: TemplateDraft,
	saved: TemplateDraft
): Partial<TemplateDraft> {
	const name = draft.name.trim();
	const description = draft.description.trim();
	const out: Partial<TemplateDraft> = {};
	if (name !== saved.name) {
		out.name = name;
	}
	if (description !== saved.description) {
		out.description = description;
	}
	if (draft.poolId !== saved.poolId) {
		out.poolId = draft.poolId;
	}
	if (!same([...draft.packIds].sort(), [...saved.packIds].sort())) {
		out.packIds = draft.packIds;
	}
	for (const field of ["plugins", "settings"] as const) {
		if (!same(draft[field], saved[field])) {
			Object.assign(out, { [field]: draft[field] });
		}
	}
	return out;
}

/** Why the draft cannot be saved, in words; null when it can. */
export const draftProblem = (draft: TemplateDraft): string | null =>
	templateProblem(draft);

/** A game mode ticked on or off. */
export function togglePack(
	draft: TemplateDraft,
	packId: string,
	on: boolean
): TemplateDraft {
	const rest = draft.packIds.filter((id) => id !== packId);
	return { ...draft, packIds: on ? [...rest, packId] : rest };
}

/**
 * "Fill from a server's last plugin report": every file the server reported
 * goes in as on, kept as it is when the template already names it.
 */
export function fillFromReport<T extends ConfigPart>(
	part: T,
	reported: readonly { file: string; status: string | null }[]
): { added: number; part: T } {
	let next = part;
	let added = 0;
	const known = new Set(part.plugins.map((p) => p.name.toLowerCase()));
	for (const { file, status } of reported) {
		const name = cleanPlugin(file);
		if (status === null || known.has(name.toLowerCase())) {
			continue;
		}
		next = setPlugin(next, name, true);
		known.add(name.toLowerCase());
		added += 1;
	}
	return { added, part: next };
}

const PILL_TONE: Record<TemplateServerState, Tone> = {
	none: "neutral",
	pending: "wait",
	running: "good",
};

/** Where a server stands with a template, as a pill. */
export function serverPill(
	server: Pick<
		TemplateServer,
		"reportedAt" | "reportedTemplateId" | "reportedTemplateRevision"
	>,
	template: { id: string; revision: number }
): { label: string; tone: Tone } {
	const state = templateServerState(server, template);
	return {
		label: templateServerText(state, template.revision),
		tone: PILL_TONE[state],
	};
}

/** What a save of the server list does, for the confirmation. */
export function assignText(on: number, moved: number, off: number): string {
	const parts = [
		on > 0
			? `${on === 1 ? "1 server starts" : `${on} servers start`} to use this template.`
			: "",
		moved > 0
			? `${moved === 1 ? "1 of them leaves" : `${moved} of them leave`} the template ${moved === 1 ? "it is" : "they are"} on now.`
			: "",
		off > 0
			? `${off === 1 ? "1 server goes" : `${off} servers go`} back to ${off === 1 ? "its" : "their"} own map rotation, with no template: All servers and ${off === 1 ? "its" : "their"} exceptions still count.`
			: "",
		"Each server takes the change at its next map change. The map being played is not cut short.",
	];
	return parts.filter(Boolean).join(" ");
}
