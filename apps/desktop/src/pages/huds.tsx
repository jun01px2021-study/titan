// The HUDs this PC has: the one TF2 uses and the parked ones, with one step
// to switch. Switching never deletes one; Delete asks first.
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "cn";
import {
	ArrowLeftRightIcon,
	CrosshairIcon,
	DownloadIcon,
	FolderIcon,
	PowerIcon,
	SaveIcon,
	SearchIcon,
	Trash2Icon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { menuKeys, useContextMenu } from "../components/context-menu";
import { DlButton, StateChip } from "../components/download-item";
import { HudWindow } from "../components/hud-window";
import { LoadError } from "../components/load-error";
import { ModPicture } from "../components/mod-picture";
import { PageBody, PageHeader } from "../components/page";
import { Picture } from "../components/picture";
import { hudMenuItems } from "../lib/element-menus";
import { formatBytes, formatNumberFull } from "../lib/format";
import {
	goesIn,
	type Hud,
	type HudPlan,
	hudName,
	hudSource,
	makesRoom,
	splitHuds,
} from "../lib/huds";
import { modPicture } from "../lib/images";
import { MODS } from "../lib/mods";
import type { PackState, Team } from "../lib/pack-look";
import { keys, useCommand, useContent, useHuds } from "../lib/queries";
import { call, pickZip } from "../lib/tauri";
import "../components/downloads.css";
import "../components/downloads-items.css";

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

/** Everything the page does with HUDs, and the window that waits for TF2. */
function useHudActions(huds: readonly Hud[], nameOf: (hud: Hud) => string) {
	const [plan, setPlan] = useState<HudPlan | null>(null);
	const [open, setOpen] = useState(false);
	const invalidate = [keys.custom, keys.content];
	const use = useCommand("use_hud", invalidate);
	const park = useCommand("park_hud", invalidate);
	const remove = useCommand("delete_custom_entry", invalidate);
	const uninstall = useCommand("uninstall_content_pack", invalidate);
	const save = useCommand("save_hud_file");
	const show = useCommand("open_custom_folder");

	/** Goes ahead when Steam says TF2 is closed; else the window asks. */
	const whenClosed = async (next: HudPlan) => {
		const running = await call("tf2_running").catch(() => null);
		if (running === false) {
			next.run();
			return;
		}
		setPlan(next);
		setOpen(true);
	};

	return {
		busy:
			use.isPending ||
			park.isPending ||
			remove.isPending ||
			uninstall.isPending,
		delete: (hud: Hud) => {
			const name = nameOf(hud);
			const done = { onSuccess: () => toast.success(`Deleted ${name}.`) };
			setPlan({
				about: hud.enabled
					? "TF2 shows its own HUD the next time the game starts."
					: "TF2 doesn't use it now, so nothing changes in the game.",
				action: "Delete",
				checks: [
					{
						text:
							hud.pack || hud.source
								? "You can install it again from Downloads. Changes you made to its files are gone."
								: "It can't be brought back. Save it as a file first to keep a copy.",
						title: `Deletes ${formatNumberFull(hud.fileCount)} files, ${formatBytes(hud.size)}`,
						tone: "stop",
					},
				],
				danger: true,
				parked: !hud.enabled,
				run: () =>
					hud.pack
						? uninstall.mutate({ key: hud.pack }, done)
						: remove.mutate({ enabled: hud.enabled, name: hud.name }, done),
				title: `Delete ${name}`,
			});
			setOpen(true);
		},
		dialog: plan ? (
			<HudWindow onOpenChange={setOpen} open={open} plan={plan} />
		) : null,
		park: (hud: Hud) => {
			const name = nameOf(hud);
			return whenClosed({
				about: "TF2 shows its own HUD the next time the game starts.",
				action: "Turn off",
				checks: [
					{
						text: "It gets parked, not deleted. Switch back any time in HUDs.",
						title: "Moves out of TF2's custom folder",
						tone: "swap",
					},
				],
				run: () =>
					park.mutate(
						{ name: hud.name },
						{ onSuccess: () => toast.success(`${name} is parked.`) }
					),
				title: `Turn off ${name}`,
			});
		},
		save: async (hud: Hud) => {
			const dest = await pickZip(true, `${nameOf(hud)}.zip`);
			if (dest) {
				save.mutate(
					{ dest, enabled: hud.enabled, name: hud.name },
					{ onSuccess: () => toast.success(`Saved ${nameOf(hud)} as a file.`) }
				);
			}
		},
		saving: save.isPending,
		show: ({ enabled, name }: Hud) => show.mutate({ enabled, name }),
		use: (hud: Hud) => {
			const name = nameOf(hud);
			const others = huds.filter((h) => h.enabled && h !== hud).map(nameOf);
			return whenClosed({
				about: "TF2 loads it the next time the game starts.",
				action: "Use this",
				checks: [goesIn(hud.name), ...makesRoom(others)],
				run: () =>
					use.mutate(
						{ enabled: hud.enabled, name: hud.name },
						{
							onSuccess: () =>
								toast.success(
									others.length > 0
										? `${name} is in use. Parked: ${others.join(", ")}.`
										: `${name} is in use.`
								),
						}
					),
				title: `Use ${name}`,
			});
		},
	};
}

type Actions = ReturnType<typeof useHudActions>;

interface HudProps {
	actions: Actions;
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

function InUse({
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

function HudRow({ actions, hud, name }: HudProps) {
	const menuFor = useContextMenu();
	const menu = () =>
		hudMenuItems({
			delete: () => actions.delete(hud),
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

function HudList({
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

function NoneInUse({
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

export function HudsPage({ onGo }: { onGo: (page: string) => void }) {
	const query = useHuds();
	const packs = useContent().data?.packs ?? [];
	const huds = query.data ?? [];
	const nameOf = (hud: Hud) => hudName(hud, packs);
	const actions = useHudActions(huds, nameOf);
	const { alsoOn, inUse, parked } = splitHuds(huds);
	const rows = (list: Hud[]) =>
		list.map((hud) => (
			<HudRow
				actions={actions}
				hud={hud}
				key={`${hud.enabled}:${hud.name}`}
				name={nameOf(hud)}
			/>
		));
	return (
		<>
			<PageHeader
				description="The one TF2 uses, and the ones you keep for later."
				title="HUDs"
			/>
			<PageBody className="dl-page">
				{query.error ? (
					<LoadError
						error={query.error}
						query={query}
						title="HUDs unavailable"
					/>
				) : null}
				{query.isPending ? <Skeleton className="h-62 rounded-3xl" /> : null}
				{query.data && inUse ? (
					<InUse
						actions={actions}
						hud={inUse}
						mixed={alsoOn.length > 0}
						name={nameOf(inUse)}
					/>
				) : null}
				{query.data && !inUse ? (
					<NoneInUse onGo={onGo} parked={parked.length > 0} />
				) : null}
				{alsoOn.length > 0 ? (
					<HudList
						note="TF2 mixes the files of HUDs that are on together. Keep one; the rest get parked."
						title="Also on"
					>
						{rows(alsoOn)}
					</HudList>
				) : null}
				{parked.length > 0 ? (
					<HudList
						note="Kept on this PC and not loaded by TF2. TF2 uses one HUD at a time."
						title="Parked"
					>
						{rows(parked)}
					</HudList>
				) : null}
				{actions.dialog}
			</PageBody>
		</>
	);
}
