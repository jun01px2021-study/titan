"use client";

import type {
	ServerTemplateList,
	TemplatePack,
} from "@hype/contracts/staff-server-templates";
import { Checkbox } from "@hype/ui/components/checkbox";
import Link from "next/link";
import { useId } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { modeHref } from "../server-links";
import { togglePack } from "./template-draft";
import type { TemplateDraftState } from "./use-template-draft";

function ModeRow({
	mode,
	checked,
	canEdit,
	onCheck,
}: {
	mode: TemplatePack;
	checked: boolean;
	canEdit: boolean;
	onCheck: (on: boolean) => void;
}) {
	const id = useId();
	return (
		<li className="flex items-start gap-3 py-2">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={!canEdit}
				id={id}
				onCheckedChange={onCheck}
			/>
			<div className="min-w-0 flex-1 space-y-0.5">
				<label className="block text-sm" htmlFor={id}>
					{mode.name}
				</label>
				<p className="break-words text-muted-foreground text-xs">
					{mode.matches.length > 0
						? `For ${mode.matches.join(", ")}`
						: "For no maps yet"}
					{" · "}
					<Link
						className="text-foreground underline-offset-4 hover:underline focus-visible:underline"
						href={modeHref(mode.id)}
					>
						Open game mode
					</Link>
				</p>
			</div>
		</li>
	);
}

/** Which game modes the servers of a template play. */
export function TemplateModesPanel({
	canEdit,
	edit,
	list,
}: {
	canEdit: boolean;
	edit: TemplateDraftState;
	list: ServerTemplateList;
}) {
	const { draft } = edit;
	return (
		<Panel aria-label="Game modes">
			<PanelTitle
				hint="A game mode adds its plugins and settings on its own maps, such as ph_* for Prop Hunt. Two game modes of one template cannot be for the same map."
				title="Game modes"
			/>
			{list.packs.length > 0 ? (
				<ul className="mt-2">
					{list.packs.map((mode) => (
						<ModeRow
							canEdit={canEdit}
							checked={draft.packIds.includes(mode.id)}
							key={mode.id}
							mode={mode}
							onCheck={(on) =>
								edit.setDraft({
									packIds: togglePack(draft, mode.id, on).packIds,
								})
							}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					No game modes yet. Make them on the Templates page.
				</p>
			)}
		</Panel>
	);
}
