"use client";

import type { ConsoleModAccess } from "@hype/contracts/server-console";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { useSaveConsole } from "./console-queries";

const ACCESS_ID = "console-mods";
const OPTIONS: readonly { label: string; value: ConsoleModAccess }[] = [
	{ label: "No access", value: "none" },
	{ label: "Read the console", value: "read" },
	{ label: "Read, and send the common jobs", value: "send" },
];

/** What moderators may do in every console (owners). */
export function ModAccess({ mods }: { mods: ConsoleModAccess }) {
	const save = useSaveConsole<{ mods: ConsoleModAccess }>("/access");
	return (
		<Panel aria-label="Moderators" className="space-y-3">
			<PanelTitle
				hint="Admins always read and send. This counts for every server."
				title="Moderators"
			/>
			<Label className="sr-only" htmlFor={ACCESS_ID}>
				What moderators may do
			</Label>
			<OptionSelect
				className="sm:max-w-sm"
				disabled={save.isPending}
				id={ACCESS_ID}
				onValueChange={(next) => save.mutate({ mods: next })}
				options={OPTIONS}
				value={mods}
			/>
		</Panel>
	);
}
