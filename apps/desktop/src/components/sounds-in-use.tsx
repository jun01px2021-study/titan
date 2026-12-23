// What TF2 plays when you hit and when you kill: the sound and who made it,
// what else in tf/custom brings one, and the way back to TF2's own.
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	ExternalLinkIcon,
	FolderIcon,
	RotateCcwIcon,
	Volume2Icon,
} from "lucide-react";

import type { GameSettings } from "../lib/game-settings";
import { goTo } from "../lib/nav-history";
import { useCommand } from "../lib/queries";
import { useSoundsBusy, useSoundsInUse, useSoundUse } from "../lib/sound-use";
import {
	KINDS,
	NOUN,
	type SoundKind,
	type SoundStatus,
	settingProblem,
	TITLE,
	winnerText,
} from "../lib/sounds";
import { call } from "../lib/tauri";
import { useGameSettings } from "../lib/use-game-settings";
import { DownloadPanel } from "./download-frame";
import { DlButton } from "./download-item";
import { ListenButton } from "./listen-button";
import { LoadError } from "./load-error";

/** TF2's own settings keep the sound silent. */
function SettingNote({
	kind,
	settings,
}: {
	kind: SoundKind;
	settings: GameSettings;
}) {
	const { turningOn, turnOn } = useSoundUse();
	const problem = settingProblem(kind, settings);
	if (!problem) {
		return null;
	}
	return (
		<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
			<p className="!text-foreground min-w-40 flex-1">{problem.text}</p>
			{problem.fix ? (
				<DlButton
					disabled={turningOn}
					icon={<Volume2Icon />}
					label={problem.fix}
					look="brand"
					name={`${TITLE[kind]}: ${problem.fix}`}
					onClick={() => turnOn(kind)}
				/>
			) : null}
		</div>
	);
}

/** The sound TF2 plays: the launcher's with its maker, or whose it is. */
function Playing({ kind, status }: { kind: SoundKind; status: SoundStatus }) {
	const link = useCommand("open_link");
	const [first] = status.entries;
	const ours = first?.mine ? status.mine : null;
	if (!ours) {
		return <h3 className="dl-name">{first?.label ?? "TF2's own"}</h3>;
	}
	const { author, licence, name, url } = ours;
	return (
		<div className="flex items-center gap-2.5">
			<ListenButton
				id={`used:${kind}`}
				name={`your ${NOUN[kind]}`}
				source={() => call("gamebanana_sound_sample", { kind })}
			/>
			<div className="min-w-0 flex-1">
				<h3 className="dl-name">{name}</h3>
				<p>{[author && `by ${author}`, licence].filter(Boolean).join(" · ")}</p>
			</div>
			<DlButton
				icon={<ExternalLinkIcon />}
				iconOnly
				label="Open on GameBanana"
				look="ghost"
				name={`${name}: open on GameBanana`}
				onClick={() => link.mutate({ url })}
			/>
		</div>
	);
}

function BackButton({
	kind,
	status,
}: {
	kind: SoundKind;
	status: SoundStatus;
}) {
	const { backBusy, startBack } = useSoundUse();
	const coming = useSoundsBusy()[kind] !== undefined;
	const only = status.entries.every((entry) => entry.mine) && !status.off;
	return (
		<DlButton
			disabled={backBusy || coming}
			icon={<RotateCcwIcon />}
			label={only ? "Back to TF2's own" : "Remove"}
			name={
				only ? `Back to TF2's own ${NOUN[kind]}` : `Remove your ${NOUN[kind]}`
			}
			onClick={() => startBack(kind)}
		/>
	);
}

function InUse({
	settings,
	status,
}: {
	settings: GameSettings | undefined;
	status: SoundStatus;
}) {
	const { entries, kind, mine, off } = status;
	const others = off || entries.some((entry) => !entry.mine);
	const text = winnerText(status);
	return (
		<DownloadPanel title={TITLE[kind]}>
			<Playing kind={kind} status={status} />
			{text ? <p className="mt-2.5">{text}</p> : null}
			{entries.length > 0 && settings ? (
				<SettingNote kind={kind} settings={settings} />
			) : null}
			{mine || others ? (
				<div className="mt-3 flex flex-wrap gap-2">
					{mine ? <BackButton kind={kind} status={status} /> : null}
					{others ? (
						<DlButton
							icon={<FolderIcon />}
							label="Installations"
							look="ghost"
							name={`${TITLE[kind]}: open Installations`}
							onClick={() => goTo("custom")}
						/>
					) : null}
				</div>
			) : null}
		</DownloadPanel>
	);
}

export function SoundsInUse() {
	const inUse = useSoundsInUse();
	const settings = useGameSettings().data;
	if (inUse.error && !inUse.data) {
		return (
			<div className="mb-5">
				<LoadError
					error={inUse.error}
					query={inUse}
					title="The sounds in use didn't load"
				/>
			</div>
		);
	}
	return (
		<section
			aria-busy={inUse.isPending}
			aria-label="In use"
			className="mb-6 grid items-start gap-3 sm:grid-cols-2"
		>
			{inUse.data
				? inUse.data.map((status) => (
						<InUse key={status.kind} settings={settings} status={status} />
					))
				: KINDS.map((kind) => (
						<Skeleton className="h-32 rounded-[20px]" key={kind} />
					))}
		</section>
	);
}
