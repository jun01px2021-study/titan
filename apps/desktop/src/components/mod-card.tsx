// One GameBanana mod on the Mods page. The whole card opens its page; the
// button installs it when there is only one file to pick.
import { DownloadIcon, XIcon } from "lucide-react";

import {
	cardFigures,
	type ModCard as Mod,
	type ModUpdate,
	modKey,
	modStatus,
} from "../lib/gamebanana";
import type { CustomEntry } from "../lib/installs";
import { packState, type Team } from "../lib/pack-look";
import { isActivePhase } from "../lib/queries";
import { timeAgo } from "../lib/time";
import type { ProgressEvent } from "../lib/types";
import { DlButton, StateBar, StateChip } from "./download-item";
import { ModPicture } from "./mod-picture";

const TEAMS: Team[] = ["red", "blu", "grn"];

/** A mod has no colour of its own: it keeps one of TF2's. */
export const modTeam = (id: number): Team => TEAMS[id % TEAMS.length] ?? "blu";

export function ModCard({
	entry,
	mod,
	onCancel,
	onInstall,
	onOpen,
	progress,
	starting,
	update,
}: {
	/** What `tf/custom` has of it. */
	entry: CustomEntry | undefined;
	mod: Mod;
	onCancel: () => void;
	onInstall: () => void;
	onOpen: () => void;
	progress: Partial<Record<string, ProgressEvent>>;
	/** Its files are being looked up. */
	starting: boolean;
	update: ModUpdate | undefined;
}) {
	const event = progress[modKey(mod.id)];
	const active = isActivePhase(event?.phase);
	const running = starting || active;
	const state = packState(
		{ status: modStatus(entry, update) },
		{ progress: event, queued: false, running }
	);
	return (
		<div className="dl-item dl-card" data-team={modTeam(mod.id)}>
			<button
				aria-label={`${mod.name}: details`}
				className="dl-open"
				onClick={onOpen}
				type="button"
			/>
			<div className="dl-cover">
				<ModPicture url={mod.picture} />
				<div className="dl-scrim" />
				<StateChip state={state} />
				<StateBar name={mod.name} state={state} />
			</div>
			<div className="dl-body">
				<div className="dl-txt">
					<h3 className="dl-name line-clamp-2" title={mod.name}>
						{mod.name}
					</h3>
					<p className="dl-meta truncate">
						{[mod.author, mod.category].filter(Boolean).join(" · ")}
					</p>
					<p className="dl-meta">{cardFigures(mod)}</p>
					<p className="dl-meta">Updated {timeAgo(mod.updated)}</p>
				</div>
				{entry || running ? null : (
					<DlButton
						icon={<DownloadIcon />}
						label="Install"
						name={`Install ${mod.name}`}
						onClick={onInstall}
					/>
				)}
				{active ? (
					<DlButton
						icon={<XIcon />}
						iconOnly
						label="Cancel"
						look="ghost"
						name={`Cancel ${mod.name}`}
						onClick={onCancel}
					/>
				) : null}
			</div>
		</div>
	);
}
