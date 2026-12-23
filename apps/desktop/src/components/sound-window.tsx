// What a hit sound or kill sound asks before it goes into TF2, over any page:
// to close TF2, or which of the sounds in the download. Closing it changes
// nothing.
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { useEffect, useId, useRef, useState } from "react";

import { goesIn } from "../lib/huds";
import { useCommand, useTf2Running } from "../lib/queries";
import { stopListening } from "../lib/sound-player";
import {
	answered,
	type SoundAsk,
	useSoundAsk,
	useSoundUse,
} from "../lib/sound-use";
import {
	firstPick,
	NOUN,
	optionNote,
	SOUND_KEY,
	unusableText,
} from "../lib/sounds";
import { call } from "../lib/tauri";
import { ConfirmAction } from "./confirm-action";
import { Check, gameCheck, HudWindow } from "./hud-window";
import { ListenButton } from "./listen-button";

type PickAsk = Extract<SoundAsk, { what: "pick" }>;

function PickWindow({ ask }: { ask: PickAsk }) {
	const { kind, question, sound } = ask;
	const { options, unusable } = question;
	const { use } = useSoundUse();
	const discard = useCommand("gamebanana_sound_discard", [], {
		quiet: () => true,
	});
	const running = useTf2Running(true).data;
	const [picked, setPicked] = useState(() => firstPick(kind, options));
	const going = useRef<boolean>(false);
	const group = useId();
	useEffect(() => stopListening, []);
	const close = (open: boolean) => {
		if (open) {
			return;
		}
		answered(ask);
		if (!going.current) {
			discard.mutate({ kind });
		}
	};
	return (
		<AlertDialog onOpenChange={close} open>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Pick your {NOUN[kind]}</AlertDialogTitle>
					<AlertDialogDescription>
						{sound.name} comes with {options.length} sound
						{options.length === 1 ? "" : "s"}. Listen, then pick one.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<div className="-mx-1 max-h-[50vh] space-y-3 overflow-y-auto px-1">
					<fieldset className="space-y-2">
						<legend className="sr-only">Sounds</legend>
						{options.map((option, i) => {
							const id = `${group}-${i}`;
							return (
								<div
									className="flex items-center gap-2 rounded-2xl bg-foreground/[0.06] pr-2.5 hover:bg-foreground/10"
									key={option.id}
								>
									<label
										className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3.5"
										htmlFor={id}
									>
										<input
											checked={picked === option.id}
											className="size-4 shrink-0 accent-brand"
											id={id}
											name={group}
											onChange={() => setPicked(option.id)}
											type="radio"
										/>
										<span className="min-w-0">
											<span className="block break-words font-semibold text-sm">
												{option.name}
											</span>
											<span className="block break-words text-muted-foreground text-sm">
												{optionNote(option)}
											</span>
										</span>
									</label>
									<ListenButton
										id={`pick:${option.id}`}
										name={option.name}
										source={() =>
											call("gamebanana_sound_sample", {
												kind,
												pick: option.id,
											})
										}
									/>
								</div>
							);
						})}
					</fieldset>
					{unusable > 0 ? (
						<p className="text-muted-foreground text-sm">
							{unusableText(unusable)}
						</p>
					) : null}
					{running ? (
						<ul>
							<Check {...gameCheck(running)} />
						</ul>
					) : null}
				</div>
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<ConfirmAction
						disabled={running === true || picked === null}
						onClick={() => {
							if (picked !== null) {
								going.current = true;
								use(kind, sound, picked);
							}
						}}
					>
						{running ? "Waiting for TF2 to close" : `Use as ${NOUN[kind]}`}
					</ConfirmAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

export function SoundWindow() {
	const ask = useSoundAsk();
	const { back, use } = useSoundUse();
	if (!ask) {
		return null;
	}
	const { kind } = ask;
	if (ask.what === "pick") {
		return <PickWindow ask={ask} key={`${kind}:${ask.sound.id}`} />;
	}
	return (
		<HudWindow
			onOpenChange={(open) => {
				if (!open) {
					answered(ask);
				}
			}}
			open
			plan={
				ask.what === "use"
					? {
							about: "TF2 plays it the next time the game starts.",
							action: `Use as ${NOUN[kind]}`,
							checks: [goesIn(SOUND_KEY[kind])],
							run: () => use(kind, ask.sound),
							title: `Use ${ask.sound.name}`,
						}
					: {
							about: "You can pick it again at any time.",
							action: "Remove",
							checks: [],
							run: () => back(kind),
							title: `Remove your ${NOUN[kind]}`,
						}
			}
		/>
	);
}
