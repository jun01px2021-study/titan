"use client";

import { MAP_WEEK_LIST_MAX } from "@hype/contracts/staff-map-week";
import { parseMapNames } from "@hype/contracts/staff-maps-commands";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { ListOrderedIcon } from "lucide-react";
import { useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { useFormErrors } from "@/hooks/use-form-errors";
import { countLabel } from "@/lib/format";

import { useMapWeekChange } from "./map-week-queries";

const FIELD = "map-week-list";

/** Why the typed list cannot be saved; null when it can. */
function listProblem(text: string): string | null {
	const { invalid, names } = parseMapNames(text);
	if (invalid.length > 0) {
		return `Not a map name: ${invalid[0]}`;
	}
	return names.length > MAP_WEEK_LIST_MAX
		? `Use at most ${MAP_WEEK_LIST_MAX} maps.`
		: null;
}

/** The maps the weeks go through. Mount with a fresh `key` per saved list. */
export function WeekListPanel({
	canEdit,
	list,
}: {
	canEdit: boolean;
	list: readonly string[];
}) {
	const saved = list.join("\n");
	const [text, setText] = useState(saved);
	const form = useFormErrors();
	const change = useMapWeekChange();
	return (
		<Panel aria-label="The list" className="space-y-4">
			<PanelTitle
				hint={
					list.length > 0
						? `${countLabel(list.length, "map")}. Each week takes the first one that was not used yet, then the one used longest ago.`
						: "The list is empty: each week takes a community map from our map pools, the most played one first."
				}
				icon={ListOrderedIcon}
				title="The list"
			/>
			<form
				className="space-y-4"
				noValidate
				onSubmit={form.onSubmit(
					() =>
						change.mutate({
							body: { maps: parseMapNames(text).names },
							done: "List saved",
							path: "list",
						}),
					() => ({ [FIELD]: listProblem(text) })
				)}
			>
				<Field>
					<FieldLabel htmlFor={FIELD}>Map names, one per line</FieldLabel>
					<Textarea
						className="max-h-64"
						id={FIELD}
						onChange={(event) => {
							setText(event.target.value);
							form.clear(FIELD);
						}}
						placeholder={"koth_harvest_final\npl_upward"}
						readOnly={!canEdit}
						rows={6}
						spellCheck={false}
						value={text}
						{...form.invalid(FIELD)}
					/>
					{form.error(FIELD)}
					<FieldDescription>
						Maps from the map library. A new list counts from the next week on.
					</FieldDescription>
				</Field>
				{canEdit ? (
					<Button
						busy={change.isPending}
						disabled={text === saved}
						type="submit"
					>
						Save the list
					</Button>
				) : null}
			</form>
		</Panel>
	);
}
