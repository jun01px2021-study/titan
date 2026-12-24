"use client";

import {
	type PluginUploadOptions,
	type PluginUploadTargets,
	serversOfTargets,
} from "@hype/contracts/staff-plugin-uploads";
import { Checkbox } from "@hype/ui/components/checkbox";
import { type ReactNode, useId, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { countLabel } from "@/lib/format";

import { placeText } from "../server-list-tools";
import { ServerPlaceName } from "../server-place-name";
import { withTarget } from "./upload-model";

/** Who gets a plugin with each choice; a page with another use has its own. */
const UPLOAD_HINTS: Record<keyof PluginUploadTargets, string> = {
	packIds:
		"The plugin loads only on maps of the game mode, on every server that plays it.",
	serverIds: "The plugin runs on these servers, on every map.",
	templateIds:
		"Every server on the template runs it, also servers that join the template later.",
};

/** Lists longer than this get a search box. */
const LONG = 8;

function Choice({
	checked,
	children,
	disabled,
	note,
	onCheck,
}: {
	checked: boolean;
	children: ReactNode;
	disabled: boolean;
	note?: string;
	onCheck: (on: boolean) => void;
}) {
	const id = useId();
	return (
		<li className="flex items-start gap-3 py-2">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={disabled}
				id={id}
				onCheckedChange={onCheck}
			/>
			<label className="min-w-0 flex-1 text-sm" htmlFor={id}>
				{children}
				{note ? (
					<span className="block text-muted-foreground text-xs">{note}</span>
				) : null}
			</label>
		</li>
	);
}

function Group({
	children,
	hint,
	title,
}: {
	children: ReactNode;
	hint: string;
	title: string;
}) {
	return (
		<fieldset className="min-w-0">
			<legend className="font-medium text-sm">{title}</legend>
			<p className="text-muted-foreground text-xs">{hint}</p>
			{children}
		</fieldset>
	);
}

/** "3 servers: Dodgeball 1, Dodgeball 2, Jump": what a template or mode reaches. */
function reachText(
	serverIds: readonly string[],
	names: ReadonlyMap<string, string>
): string {
	if (serverIds.length === 0) {
		return "No server uses it now";
	}
	const list = serverIds.map((id) => names.get(id) ?? "Unknown server");
	return `${countLabel(serverIds.length, "server")}: ${list.join(", ")}`;
}

/** Pick servers one by one, by server template or by game mode. */
export function TargetPicker({
	disabled,
	hints = UPLOAD_HINTS,
	onChange,
	options,
	targets,
}: {
	disabled: boolean;
	hints?: Record<keyof PluginUploadTargets, string>;
	onChange: (targets: PluginUploadTargets) => void;
	options: PluginUploadOptions;
	targets: PluginUploadTargets;
}) {
	const [search, setSearch] = useState("");
	const names = new Map(options.servers.map(({ id, name }) => [id, name]));
	const words = search.toLowerCase().split(" ").filter(Boolean);
	const shown = options.servers.filter((server) => {
		const text = placeText(server).toLowerCase();
		return words.every((word) => text.includes(word));
	});
	// Servers already in the choice through a template or a game mode.
	const shared = new Set(
		serversOfTargets({ ...targets, serverIds: [] }, options)
	);
	const check = (key: keyof PluginUploadTargets, id: string) => (on: boolean) =>
		onChange(withTarget(targets, key, id, on));
	return (
		<div className="space-y-5">
			<Group hint={hints.serverIds} title="Servers">
				{options.servers.length > LONG ? (
					<SearchField
						className="mt-2"
						label="Search servers"
						onChange={setSearch}
						placeholder="Name, address or country"
						value={search}
					/>
				) : null}
				{options.servers.length === 0 ? (
					<p className="py-2 text-sm">
						No game servers are registered yet. Add one under Game servers.
					</p>
				) : null}
				{options.servers.length > 0 && shown.length === 0 ? (
					<p className="py-2 text-sm">No server matches "{search.trim()}".</p>
				) : null}
				<ul className="mt-1">
					{shown.map((server) => (
						<Choice
							checked={targets.serverIds.includes(server.id)}
							disabled={disabled}
							key={server.id}
							note={
								shared.has(server.id)
									? "Already picked by a template or game mode below"
									: undefined
							}
							onCheck={check("serverIds", server.id)}
						>
							<ServerPlaceName place={server} />
						</Choice>
					))}
				</ul>
			</Group>
			{options.templates.length > 0 ? (
				<Group hint={hints.templateIds} title="Server templates">
					<ul className="mt-1">
						{options.templates.map((template) => (
							<Choice
								checked={targets.templateIds.includes(template.id)}
								disabled={disabled}
								key={template.id}
								note={reachText(template.serverIds, names)}
								onCheck={check("templateIds", template.id)}
							>
								<span className="font-medium">{template.name}</span>
							</Choice>
						))}
					</ul>
				</Group>
			) : null}
			{options.packs.length > 0 ? (
				<Group hint={hints.packIds} title="Game modes">
					<ul className="mt-1">
						{options.packs.map((pack) => (
							<Choice
								checked={targets.packIds.includes(pack.id)}
								disabled={disabled}
								key={pack.id}
								note={reachText(pack.serverIds, names)}
								onCheck={check("packIds", pack.id)}
							>
								<span className="font-medium">{pack.name}</span>
							</Choice>
						))}
					</ul>
				</Group>
			) : null}
		</div>
	);
}
