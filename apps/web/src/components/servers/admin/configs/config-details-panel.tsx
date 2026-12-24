"use client";

import {
	CONFIG_DESCRIPTION_MAX,
	CONFIG_MATCHES_MAX,
	CONFIG_NAME_MAX,
	isMapMatch,
	MAP_MATCH_HINT,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { parseMatches } from "./config-draft";
import type { ConfigDraftState } from "./use-config-draft";

/** `vsh_*` and whole map names: which maps the game mode is for. */
function MatchList({
	matches,
	canEdit,
	onChange,
}: {
	matches: string[];
	canEdit: boolean;
	onChange: (matches: string[]) => void;
}) {
	const [text, setText] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const submit = (e: FormEvent) => {
		e.preventDefault();
		const added = parseMatches(text);
		const bad = added.find((match) => !isMapMatch(match));
		if (bad !== undefined) {
			setProblem(`"${bad}" is not a map. ${MAP_MATCH_HINT}.`);
			return;
		}
		const next = parseMatches([...matches, ...added].join(" "));
		if (next.length > CONFIG_MATCHES_MAX) {
			setProblem(
				`A game mode names ${CONFIG_MATCHES_MAX} maps or prefixes at most.`
			);
			return;
		}
		onChange(next);
		setText("");
		setProblem(null);
	};
	return (
		<div className="space-y-2">
			<p className="font-medium text-sm">Maps of this game mode</p>
			{matches.length > 0 ? (
				<ul
					aria-label="Maps of this game mode"
					className="flex flex-wrap gap-1.5"
				>
					{matches.map((match) => (
						<li
							className="flex items-center gap-1 rounded-md bg-tint py-1 pr-1 pl-2.5 font-mono text-sm"
							key={match}
						>
							{match}
							{canEdit ? (
								<button
									aria-label={`Remove ${match}`}
									className="grid size-7 place-items-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
									onClick={() => onChange(matches.filter((m) => m !== match))}
									type="button"
								>
									<XIcon aria-hidden className="size-3.5" />
								</button>
							) : null}
						</li>
					))}
				</ul>
			) : (
				<p className="text-sm text-warning">
					None yet: the game mode is for no map.
				</p>
			)}
			{canEdit ? (
				<form className="space-y-2" onSubmit={submit}>
					<label className="sr-only" htmlFor="pack-matches">
						Maps to add
					</label>
					<div className="flex gap-2">
						<Input
							autoComplete="off"
							className="font-mono"
							id="pack-matches"
							onChange={(e) => {
								setText(e.target.value);
								setProblem(null);
							}}
							placeholder="vsh_*, arena_well"
							spellCheck={false}
							value={text}
						/>
						<Button disabled={!text.trim()} type="submit" variant="outline">
							<PlusIcon data-icon="inline-start" />
							Add
						</Button>
					</div>
					{problem ? (
						<p className="text-sm text-warning" role="alert">
							{problem}
						</p>
					) : (
						<p className="text-muted-foreground text-xs">{MAP_MATCH_HINT}.</p>
					)}
				</form>
			) : null}
		</div>
	);
}

/** Name, note and maps of a game mode; the note of the other kinds. */
export function ConfigDetailsPanel({
	edit,
	isPack,
	canEdit,
}: {
	edit: ConfigDraftState;
	isPack: boolean;
	canEdit: boolean;
}) {
	const { draft } = edit;
	return (
		<Panel aria-label="Details" className="space-y-4">
			<PanelTitle title="Details" />
			{isPack ? (
				<Field>
					<FieldLabel htmlFor="config-name">Name</FieldLabel>
					<Input
						autoComplete="off"
						id="config-name"
						maxLength={CONFIG_NAME_MAX}
						onChange={(e) => edit.edit((d) => ({ ...d, name: e.target.value }))}
						readOnly={!canEdit}
						value={draft.name}
					/>
				</Field>
			) : null}
			<Field>
				<FieldLabel htmlFor="config-description">Note for staff</FieldLabel>
				<Textarea
					id="config-description"
					maxLength={CONFIG_DESCRIPTION_MAX}
					onChange={(e) =>
						edit.edit((d) => ({ ...d, description: e.target.value }))
					}
					placeholder={canEdit ? "What this is for" : ""}
					readOnly={!canEdit}
					rows={2}
					value={draft.description}
				/>
			</Field>
			{isPack ? (
				<MatchList
					canEdit={canEdit}
					matches={draft.matches}
					onChange={(matches) => edit.edit((d) => ({ ...d, matches }))}
				/>
			) : null}
		</Panel>
	);
}
