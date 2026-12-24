// How the HUDs page shows a HUD: the one in use as a big card, the rest as
// rows, each with its buttons and the same steps on right-click.
import { cn } from "cn";
import {
	ArrowLeftRightIcon,
	CrosshairIcon,
	DownloadIcon,
	FolderIcon,
	PencilIcon,
	PowerIcon,
	SaveIcon,
	SearchIcon,
	Trash2Icon,
} from "lucide-react";
import type { ReactNode } from "react";

import { hudMenuItems } from "../lib/element-menus";
import { type Hud, hudSource } from "../lib/huds";
import { modPicture } from "../lib/images";
import { MODS } from "../lib/mods";
import type { PackState, Team } from "../lib/pack-look";
import { menuKeys, useContextMenu } from "./context-menu";
import { DlButton, StateChip } from "./download-item";
import type { HudActions } from "./hud-actions";
import { ModPicture } from "./mod-picture";
import { Picture } from "./picture";

const IN_USE: PackState = { kind: "installed", label: "In use", percent: null };
const TEAMS: Team[] = ["red", "blu", "grn"];

/** A HUD from elsewhere has no picture: it keeps one of TF2's colours. */
function teamOf({ name, pack }: Hud): Team {
	const sum = [...name].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0);
	return MODS[pack ?? ""]?.team ?? TEAMS[sum % TEAMS.length] ?? "red";
}

function Art({ className, hud }: { className?: string; hud: Hud }) {
	const art = MODS[hud.pack ?? ""]?.art;
	return (
		<div className={cn("dl-thumb", className)}>
			{art ? (
				<Picture alt="" src={art.cover} />
			) : (
				<ModPicture
					blank={
						<span
							aria-hidden="true"
							className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_40%,rgb(255_255_255/0.16),transparent_70%)] text-white/80"
						>
							<CrosshairIcon className="size-1/3" />
						</span>
					}
					url={hud.source?.picture}
				/>
			)}
		</div>
	);
}

interface HudProps {
	actions: HudActions;
	hud: Hud;
	name: string;
}

function ShowButton({ actions, hud, name }: HudProps) {
	return (
		<DlButton
			icon={<FolderIcon />}
			iconOnly
			label="Show in folder"
			look="ghost"
			name={`Show ${name} in its folder`}
			onClick={() => actions.show(hud)}
		/>
	);
}

function DeleteButton({ actions, hud, name }: HudProps) {
	return (
		<DlButton
			disabled={actions.busy}
			icon={<Trash2Icon />}
			iconOnly
			label="Delete"
			look="ghost"
			name={`Delete ${name}`}
			onClick={() => actions.delete(hud)}
		/>
	);
}

export function InUse({
	actions,
	hud,
	mixed,
	name,
}: HudProps & { /** Another HUD is on too. */ mixed: boolean }) {
	const menuFor = useContextMenu();
	const pictured = Boolean(
		MODS[hud.pack ?? ""]?.art ?? modPicture(hud.source?.picture)
	);
	const menu = () =>
		hudMenuItems({
			delete: () => actions.delete(hud),
			edit: hud.made ? () => actions.edit(hud) : undefined,
			open: () => actions.show(hud),
			park: () => actions.park(hud),
			save: () => actions.save(hud),
			use: mixed ? () => actions.use(hud) : undefined,
		});
	return (
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: only adds the right-click menu; every action is also a button here
		<section
			aria-label={`In use: ${name}`}
			className={cn(
				"dl-item grid overflow-hidden rounded-3xl",
				pictured
					? "grid-cols-[43%_minmax(0,1fr)] lg:min-h-62"
					: "min-h-48 grid-cols-[12rem_minmax(0,1fr)] max-lg:grid-cols-[9rem_minmax(0,1fr)]"
			)}
			data-team={teamOf(hud)}
			onContextMenu={menuFor(menu, name)}
			onKeyDown={menuKeys(menu)}
		>
			<Art className="!aspect-auto !rounded-none h-full" hud={hud} />
			<div className="flex flex-col items-start bg-[linear-gradient(100deg,color-mix(in_oklab,var(--dl-team)_26%,var(--card)),color-mix(in_oklab,var(--dl-team)_12%,var(--card)))] p-6 max-lg:p-5">
				<StateChip state={IN_USE} />
				<h2 className="dl-title !flex-none max-lg:!text-2xl mt-3 break-words [overflow-wrap:anywhere]">
					{name}
				</h2>
				<p className="mt-1.5 text-muted-foreground text-sm">
					{hudSource(hud)}. TF2 loads it the next time the game starts.
				</p>
				<div className="dark:[&_[data-look=soft]]:!bg-white/12 mt-auto flex flex-wrap items-center gap-2 pt-5">
					{mixed ? (
						<DlButton
							disabled={actions.busy}
							icon={<ArrowLeftRightIcon />}
							label="Use only this"
							look="brand"
							name={`${name}: use only this`}
							onClick={() => actions.use(hud)}
						/>
					) : null}
					{hud.made ? (
						<DlButton
							icon={<PencilIcon />}
							label="Edit in builder"
							name={`${name}: edit in builder`}
							onClick={() => actions.edit(hud)}
						/>
					) : null}
					<DlButton
						disabled={actions.saving}
						icon={<SaveIcon />}
						label="Save as file"
						name={`${name}: save as file`}
						onClick={() => actions.save(hud)}
					/>
					<DlButton
						disabled={actions.busy}
						icon={<PowerIcon />}
						label="Turn off"
						name={`Turn off ${name}`}
						onClick={() => actions.park(hud)}
					/>
					<ShowButton actions={actions} hud={hud} name={name} />
					<DeleteButton actions={actions} hud={hud} name={name} />
				</div>
			</div>
		</section>
	);
}

export function HudRow({ actions, hud, name }: HudProps) {
	const menuFor = useContextMenu();
	const menu = () =>
		hudMenuItems({
			delete: () => actions.delete(hud),
			edit: hud.made ? () => actions.edit(hud) : undefined,
			open: () => actions.show(hud),
			park: hud.enabled ? () => actions.park(hud) : undefined,
			save: () => actions.save(hud),
			use: () => actions.use(hud),
		});
	return (
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: only adds the right-click menu; every action is also a button here
		<li
			className="dl-item flex items-center gap-4 rounded-2xl p-2 pr-3.5"
			data-team={teamOf(hud)}
			onContextMenu={menuFor(menu, name)}
			onKeyDown={menuKeys(menu)}
		>
			<Art className="w-32 shrink-0 rounded-xl max-lg:w-24" hud={hud} />
			<div className="min-w-0 flex-1">
				<h3 className="dl-name">{name}</h3>
				<p className="dl-meta">{hudSource(hud)}</p>
			</div>
			{hud.made ? (
				<DlButton
					icon={<PencilIcon />}
					iconOnly
					label="Edit in builder"
					look="ghost"
					name={`${name}: edit in builder`}
					onClick={() => actions.edit(hud)}
				/>
			) : null}
			<ShowButton actions={actions} hud={hud} name={name} />
			<DeleteButton actions={actions} hud={hud} name={name} />
			<DlButton
				disabled={actions.busy}
				icon={<ArrowLeftRightIcon />}
				label={hud.enabled ? "Use only this" : "Use this"}
				name={`${name}: use ${hud.enabled ? "only " : ""}this`}
				onClick={() => actions.use(hud)}
			/>
		</li>
	);
}

export function HudList({
	children,
	note,
	title,
}: {
	children: ReactNode;
	note: string;
	title: string;
}) {
	return (
		<section aria-label={title} className="mt-9">
			<div className="dl-sec">
				<div>
					<h2>{title}</h2>
					<p>{note}</p>
				</div>
			</div>
			<ul className="dl-rows">{children}</ul>
		</section>
	);
}

export function NoneInUse({
	onGo,
	parked,
}: {
	onGo: (page: string) => void;
	parked: boolean;
}) {
	return (
		<section
			className="flex min-h-40 flex-col items-start justify-center rounded-3xl bg-card p-6"
			data-team="brand"
		>
			<h2 className="dl-title !flex-none">TF2's own HUD</h2>
			<p className="mt-1.5 text-muted-foreground text-sm">
				{parked
					? "No other HUD is in use. Pick a parked one below."
					: "No other HUD is in your custom folder. Get one from Downloads or GameBanana."}
			</p>
			{parked ? null : (
				<div className="mt-5 flex flex-wrap gap-2">
					<DlButton
						icon={<DownloadIcon />}
						label="Open Downloads"
						look="brand"
						onClick={() => onGo("downloads")}
					/>
					<DlButton
						icon={<SearchIcon />}
						label="Browse GameBanana"
						onClick={() => onGo("downloads/mods")}
					/>
				</div>
			)}
		</section>
	);
}
