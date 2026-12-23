// What a GameBanana mod asks before it goes into TF2, over any page: to close
// TF2, which of the mods in the file, and whether its settings files may come
// along. Closing it installs nothing.
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { Checkbox } from "@hype/ui/components/checkbox";
import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";

import { type ModPart, modKey } from "../lib/gamebanana";
import { goesIn } from "../lib/huds";
import {
	answered,
	type ModAsk,
	useModAsk,
	useModInstall,
} from "../lib/mod-install";
import {
	canInstall,
	configCount,
	pickOne,
	questionChecks,
	tick,
} from "../lib/mod-question";
import { sizeText } from "../lib/pack-look";
import { useCommand, useTf2Running } from "../lib/queries";
import { ConfirmAction } from "./confirm-action";
import { Check, gameCheck, HudWindow } from "./hud-window";

const files = (count: number) => `${count} file${count === 1 ? "" : "s"}`;

function Choice({
	children,
	id,
	note,
	title,
}: {
	/** The tick box. */
	children: ReactNode;
	id: string;
	note: string;
	title: string;
}) {
	return (
		<label
			className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-foreground/[0.06] px-3.5 py-2.5 hover:bg-foreground/10"
			htmlFor={id}
		>
			{children}
			<span className="min-w-0">
				<span className="block break-words font-semibold text-sm">{title}</span>
				<span className="block text-muted-foreground text-sm">{note}</span>
			</span>
		</label>
	);
}

function Parts({
	onPick,
	parts,
	picked,
}: {
	onPick: (id: string, on: boolean) => void;
	parts: readonly ModPart[];
	picked: readonly string[];
}) {
	const group = useId();
	const one = pickOne(parts);
	return (
		<fieldset className="space-y-2">
			<legend className="mb-2 font-semibold text-sm">
				{one ? "Pick one" : "Pick what to install"}
			</legend>
			{parts.map((part, i) => {
				const id = `${group}-${i}`;
				const on = picked.includes(part.id);
				return (
					<Choice
						id={id}
						key={part.id}
						note={`${files(part.files)}, ${sizeText(part.size)}`}
						title={part.name}
					>
						{one ? (
							<input
								checked={on}
								className="size-4 shrink-0 accent-brand"
								id={id}
								name={group}
								onChange={() => onPick(part.id, true)}
								type="radio"
							/>
						) : (
							<Checkbox
								checked={on}
								id={id}
								onCheckedChange={(next) => onPick(part.id, next === true)}
							/>
						)}
					</Choice>
				);
			})}
		</fieldset>
	);
}

type PickAsk = Extract<ModAsk, { kind: "pick" }>;

function PickWindow({ ask }: { ask: PickAsk }) {
	const { mod, question } = ask;
	const { parts } = question;
	const { install } = useModInstall();
	const discard = useCommand("gamebanana_discard", [], { quiet: () => true });
	const running = useTf2Running(true).data;
	const [picked, setPicked] = useState<readonly string[]>(question.picked);
	const [configs, setConfigs] = useState(question.configs);
	const going = useRef<boolean>(false);
	const settings = useId();
	const count = configCount(parts, picked);
	const close = (open: boolean) => {
		if (open) {
			return;
		}
		answered(ask);
		if (!going.current) {
			discard.mutate({ id: mod.id });
		}
	};
	return (
		<AlertDialog onOpenChange={close} open>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Install {mod.name}</AlertDialogTitle>
					<AlertDialogDescription>
						{parts.length > 1
							? "This file holds more than one mod."
							: "TF2 loads it the next time the game starts."}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="-mx-1 max-h-[50vh] space-y-3 overflow-y-auto px-1">
					{parts.length > 1 ? (
						<Parts
							onPick={(id, on) => setPicked(tick(parts, picked, id, on))}
							parts={parts}
							picked={picked}
						/>
					) : null}
					{count > 0 ? (
						<Choice
							id={settings}
							note="They can change your keys and game settings. The mod goes in without them unless you tick this."
							title={`Also install ${count === 1 ? "its settings file" : `its ${count} settings files`}`}
						>
							<Checkbox
								checked={configs}
								id={settings}
								onCheckedChange={(next) => setConfigs(next === true)}
							/>
						</Choice>
					) : null}
					<ul className="space-y-2">
						{[gameCheck(running), ...questionChecks(question, picked)].map(
							(check) => (
								<Check key={check.title} {...check} />
							)
						)}
					</ul>
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<ConfirmAction
						disabled={running === true || !canInstall(parts, picked, configs)}
						onClick={() => {
							going.current = true;
							install(mod, question.fileId, { configs, parts: [...picked] });
						}}
					>
						{running ? "Waiting for TF2 to close" : "Install"}
					</ConfirmAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

export function ModWindow() {
	const ask = useModAsk();
	const { install } = useModInstall();
	if (!ask) {
		return null;
	}
	const { mod } = ask;
	if (ask.kind === "pick") {
		return (
			<PickWindow
				ask={ask}
				key={`${ask.question.key}:${ask.question.fileId}`}
			/>
		);
	}
	return (
		<HudWindow
			onOpenChange={(open) => {
				if (!open) {
					answered(ask);
				}
			}}
			open
			plan={{
				about: "TF2 loads it the next time the game starts.",
				action: "Install",
				checks: [goesIn(modKey(mod.id))],
				run: () => install(mod, ask.fileId),
				title: `Install ${mod.name}`,
			}}
		/>
	);
}
