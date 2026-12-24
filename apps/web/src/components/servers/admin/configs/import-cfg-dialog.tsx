"use client";

import { parseConfigText } from "@hype/contracts/staff-server-config-text";
import type { ConfigPart } from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useMemo, useState } from "react";

import { countLabel } from "@/lib/format";

/** What a page holds: its plugins, its settings, or both. */
export type PartShow = "both" | "plugins" | "settings";

/** A pasted file is read here, in the browser; it is never sent as it is. */
const TEXT_MAX = 100_000;
const SKIPPED_SHOWN = 8;

const PART_WORDS: Record<PartShow, string> = {
	both: "plugins and settings",
	plugins: "plugins",
	settings: "settings",
};

/** What the file holds for this page, and what stays out. */
function foundWords(show: PartShow, plugins: number, settings: number) {
	const pluginWords = countLabel(plugins, "plugin");
	const settingWords = countLabel(settings, "setting");
	if (show === "plugins") {
		return {
			found: pluginWords,
			other:
				settings > 0
					? `${settingWords} not taken: read the file under Settings too.`
					: null,
		};
	}
	if (show === "settings") {
		return {
			found: settingWords,
			other:
				plugins > 0
					? `${pluginWords} not taken: read the file under Plugins too.`
					: null,
		};
	}
	return { found: `${pluginWords} and ${settingWords}`, other: null };
}

function CfgFound({
	show,
	plugins,
	settings,
	skipped,
}: {
	show: PartShow;
	plugins: number;
	settings: number;
	skipped: string[];
}) {
	const words = foundWords(show, plugins, settings);
	const more = skipped.length - SKIPPED_SHOWN;
	return (
		<div aria-live="polite" className="space-y-1 text-sm" role="status">
			<p>
				Found {words.found}.
				{skipped.length > 0
					? ` ${countLabel(skipped.length, "line")} left out:`
					: ""}
			</p>
			{words.other ? (
				<p className="text-muted-foreground">{words.other}</p>
			) : null}
			{skipped.length > 0 ? (
				<>
					<ul className="max-h-32 overflow-y-auto rounded-lg bg-tint px-3 py-1.5 font-mono text-muted-foreground text-xs">
						{skipped.slice(0, SKIPPED_SHOWN).map((line, i) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
							<li className="break-all" key={i}>
								{line}
							</li>
						))}
						{more > 0 ? <li>and {countLabel(more, "more line")}</li> : null}
					</ul>
					<p className="text-muted-foreground text-xs">
						Commands, secrets and other files (exec) are never copied.
					</p>
				</>
			) : null}
		</div>
	);
}

/** Read a server's `.cfg` file and add its plugins and settings to a level. */
export function ImportCfgDialog({
	open,
	onOpenChange,
	target,
	show,
	onAdd,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Where they go, in words: "this game mode", "vsh_military_area". */
	target: string;
	/** Only these lines of the file are taken. */
	show: PartShow;
	onAdd: (part: ConfigPart) => void;
}) {
	const [text, setText] = useState("");
	const parsed = useMemo(() => parseConfigText(text), [text]);
	const plugins = show === "settings" ? [] : parsed.plugins;
	const settings = show === "plugins" ? [] : parsed.settings;
	const found = plugins.length + settings.length;
	const close = (next: boolean) => {
		if (!next) {
			setText("");
		}
		onOpenChange(next);
	};
	return (
		<Dialog onOpenChange={close} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Read a .cfg file</DialogTitle>
					<DialogDescription>
						Paste a server config, such as a file from map-cfg. Its{" "}
						{PART_WORDS[show]} are added to {target}. Nothing is saved until you
						press Save.
					</DialogDescription>
				</DialogHeader>
				<Field>
					<FieldLabel htmlFor="cfg-text">The file</FieldLabel>
					<Textarea
						className="max-h-[40dvh] font-mono text-xs"
						id="cfg-text"
						maxLength={TEXT_MAX}
						onChange={(e) => setText(e.target.value)}
						placeholder={
							'mp_timelimit "30"\nsm plugins load disabled/prophunt/prophunt'
						}
						rows={8}
						spellCheck={false}
						value={text}
					/>
				</Field>
				{text.trim() ? (
					<CfgFound
						plugins={parsed.plugins.length}
						settings={parsed.settings.length}
						show={show}
						skipped={parsed.skipped}
					/>
				) : null}
				<DialogFooter>
					<Button onClick={() => close(false)} variant="outline">
						Cancel
					</Button>
					<Button
						disabled={found === 0}
						onClick={() => {
							onAdd({ plugins, settings });
							close(false);
						}}
					>
						Add {found > 0 ? countLabel(found, "line") : ""}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
