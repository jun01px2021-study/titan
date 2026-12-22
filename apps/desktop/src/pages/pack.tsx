// One download's own page (#downloads/<key>): its picture, what it is, its
// screenshots, and everything that can be done with it.

import { PackIcon } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	ChevronLeftIcon,
	DownloadIcon,
	ExternalLinkIcon,
	FolderOpenIcon,
	PowerIcon,
	RefreshCwIcon,
	ShieldCheckIcon,
	Trash2Icon,
	WrenchIcon,
	XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { DlButton, Logo, StateChip } from "../components/download-item";
import {
	type PackControls,
	usePackControls,
} from "../components/pack-controls";
import { PackFiles } from "../components/pack-files";
import { PageBody } from "../components/page";
import { Picture } from "../components/picture";
import { formatNumber } from "../lib/format";
import { MODS, type ModInfo } from "../lib/mods";
import type { Art } from "../lib/pack-art";
import {
	packCount,
	packFigures,
	packSize,
	packTeam,
	relatedPacks,
	sizeText,
	type Team,
} from "../lib/pack-look";
import { isPicturesPack, savedToNote } from "../lib/pack-target";
import { cardArt, WE_ARE_TITAN } from "../lib/pictures-art";
import { useCommand } from "../lib/queries";
import { formatDate, timeAgo, useTimeZone } from "../lib/time";
import type { PackView, ProgressEvent } from "../lib/types";

function Panel({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="dl-panel">
			<h2>{title}</h2>
			{children}
		</section>
	);
}

/** Hero, screenshots, side panels and the files. */
function Frame({
	actions,
	art,
	children,
	description,
	files,
	icon,
	live,
	name,
	onBack,
	team,
}: {
	actions: ReactNode;
	art: Art | null;
	children: ReactNode;
	description: string;
	files: ReactNode;
	icon?: ReactNode;
	live?: ReactNode;
	name: string;
	onBack: () => void;
	team: Team;
}) {
	const shots = art?.shots ?? [];
	return (
		<PageBody className="dl-page pt-6">
			<div data-team={team}>
				<BackLink onBack={onBack} />
				<div className="dl-hero" data-fit={art?.fit ? "" : undefined}>
					{art ? <Picture alt="" src={art.cover} /> : null}
					<div className="dl-scrim" />
					<div className="dl-hero-in">
						<Logo art={art} icon={icon} />
						<div className="dl-grow">
							<h1 className="dl-title">{name}</h1>
							<p>{description}</p>
						</div>
						<div className="dl-acts">{actions}</div>
					</div>
				</div>
				{live}
				<div
					className="dl-cols"
					data-bare={shots.length === 0 ? "" : undefined}
				>
					{shots.length > 0 ? (
						<div className="dl-shots">
							{shots.map((src, i) => (
								<Picture
									alt={`${name}, ${i + 1} of ${shots.length}`}
									key={src}
									src={src}
								/>
							))}
						</div>
					) : null}
					<div className="dl-side">{children}</div>
				</div>
				{files}
			</div>
		</PageBody>
	);
}

/** Takes the focus, so the keyboard goes on from the top of the new page. */
function BackLink({ onBack }: { onBack: () => void }) {
	const ref = useRef<HTMLButtonElement>(null);
	useEffect(() => ref.current?.focus({ preventScroll: true }), []);
	return (
		<button className="dl-back" onClick={onBack} ref={ref} type="button">
			<ChevronLeftIcon aria-hidden="true" />
			Downloads
		</button>
	);
}

function PackActions({
	controls: { canFetch, on, state },
	pack,
}: {
	controls: PackControls;
	pack: PackView;
}) {
	if (state.kind === "running" || state.kind === "waiting") {
		return <DlButton big icon={<XIcon />} label="Cancel" onClick={on.cancel} />;
	}
	const update = pack.status === "outdated";
	return (
		<>
			{pack.local ? (
				<>
					<DlButton
						disabled={!canFetch}
						icon={<ShieldCheckIcon />}
						iconOnly
						label="Verify files"
						look="ghost"
						onClick={on.verify}
					/>
					<DlButton
						disabled={!canFetch}
						icon={<WrenchIcon />}
						iconOnly
						label="Repair"
						look="ghost"
						onClick={on.repair}
					/>
					<DlButton
						icon={<FolderOpenIcon />}
						iconOnly
						label="Open folder"
						look="ghost"
						onClick={on.openFolder}
					/>
					<DlButton
						icon={<Trash2Icon />}
						iconOnly
						label="Uninstall"
						look="ghost"
						onClick={on.uninstall}
					/>
				</>
			) : null}
			{update || pack.status === "not_installed" ? (
				<DlButton
					big
					disabled={!canFetch}
					icon={update ? <RefreshCwIcon /> : <DownloadIcon />}
					label={update ? "Update" : "Install"}
					look="brand"
					onClick={on.install}
				/>
			) : (
				<StateChip state={state} />
			)}
			{pack.status === "disabled" ? (
				<DlButton
					big
					icon={<PowerIcon />}
					label="Turn on"
					look="brand"
					onClick={on.turnOn}
				/>
			) : null}
		</>
	);
}

/** The strip under the picture while the pack runs, or why it failed or waits. */
function Live({
	pack,
	progress,
	state,
	waits,
}: {
	pack: PackView;
	progress?: ProgressEvent;
	state: PackControls["state"];
	waits: PackControls["waits"];
}) {
	if (waits) {
		return <div className="dl-activity">{waits}</div>;
	}
	if (state.kind === "failed") {
		return progress?.message ? (
			<div className="dl-activity" data-failed="" role="alert">
				{progress.message}
			</div>
		) : null;
	}
	if (state.kind !== "running" && state.kind !== "waiting") {
		return null;
	}
	const figures =
		progress && progress.bytesTotal > 0
			? `${sizeText(progress.bytesDone)} of ${sizeText(progress.bytesTotal)}`
			: null;
	const files =
		!figures && progress && progress.filesTotal > 0
			? `${formatNumber(progress.filesDone)} of ${formatNumber(progress.filesTotal)} files`
			: null;
	const speed =
		progress?.phase === "downloading" && progress.bytesPerSec > 0
			? `${sizeText(progress.bytesPerSec)} a second`
			: null;
	return (
		<div className="dl-activity">
			<div className="dl-grow">
				<div className="dl-line">
					<b>
						{state.label}
						{state.kind === "running" && state.percent !== null
							? ` ${state.percent}%`
							: ""}
					</b>
					<span>{[figures ?? files, speed].filter(Boolean).join(" · ")}</span>
				</div>
				<Progress
					aria-label={`${pack.name}: ${state.label}`}
					className="dl-bar"
					value={state.percent}
				/>
			</div>
		</div>
	);
}

function PackFacts({ pack }: { pack: PackView }) {
	const [count, ...noun] = packCount(pack).split(" ");
	const mod = Boolean(MODS[pack.key]);
	// The day it changed on the player's calendar (#960), not this PC's.
	const zone = useTimeZone();
	const published = formatDate(pack.remote?.publishedAt ?? "", zone);
	return (
		<Panel title={mod ? "About this download" : "About this pack"}>
			<dl className="dl-facts">
				<div>
					<dt>{pack.remote ? "Download size" : "Size"}</dt>
					<dd>{sizeText(packSize(pack))}</dd>
				</div>
				{count === "0" ? null : (
					<div>
						<dt className="capitalize">{noun.join(" ")}</dt>
						<dd>{count}</dd>
					</div>
				)}
				{published ? (
					<div data-words="">
						<dt>Last changed</dt>
						<dd>{published}</dd>
					</div>
				) : null}
				{pack.local ? (
					<div data-words="">
						<dt>Installed</dt>
						<dd>{timeAgo(pack.local.installedAt)}</dd>
					</div>
				) : null}
			</dl>
		</Panel>
	);
}

/** Who made a HUD or mod, with its own page, and what to know about it. */
function ModPanels({ mod }: { mod: ModInfo }) {
	const open = useCommand("open_link");
	return (
		<>
			<Panel title="Good to know">
				<p>{mod.note}</p>
			</Panel>
			<Panel title="Made by">
				<p>{mod.by}.</p>
				{mod.links.map(([label, url]) => (
					<DlButton
						icon={<ExternalLinkIcon />}
						key={url}
						label={label}
						onClick={() => open.mutate({ url })}
					/>
				))}
			</Panel>
		</>
	);
}

/** Whose pictures a Titan pack's page shows. */
function PictureCredits({ pack }: { pack: PackView }) {
	return (
		<Panel title="Picture credits">
			<p>
				{pack.key === WE_ARE_TITAN
					? "Titan players, from the We Are Titan site."
					: "Team Fortress 2 wiki, Machine Attacks, the maps' makers and Titan's own map pictures."}
			</p>
		</Panel>
	);
}

function PackPage({
	onBack,
	onOpen,
	pack,
	packs,
	progress,
	tf2Found,
}: {
	onBack: () => void;
	onOpen: (key: string) => void;
	pack: PackView;
	packs: PackView[];
	progress?: ProgressEvent;
	tf2Found: boolean;
}) {
	const controls = usePackControls(pack, progress, tf2Found);
	const art = cardArt(pack.key);
	const mod = MODS[pack.key];
	const related = relatedPacks(pack.key, packs);
	return (
		<>
			<Frame
				actions={<PackActions controls={controls} pack={pack} />}
				art={art}
				description={pack.description}
				files={<PackFiles pack={pack} />}
				icon={<PackIcon name={pack.name} pack={pack.key} />}
				live={
					<Live
						pack={pack}
						progress={progress}
						state={controls.state}
						waits={controls.waits}
					/>
				}
				name={pack.name}
				onBack={onBack}
				team={packTeam(pack.key)}
			>
				<PackFacts pack={pack} />
				{related.length > 0 ? (
					<Panel title="Goes with">
						{related.map((other) => (
							<button
								className="dl-part"
								key={other.key}
								onClick={() => onOpen(other.key)}
								type="button"
							>
								<Logo
									art={cardArt(other.key)}
									icon={<PackIcon name={other.name} pack={other.key} />}
								/>
								<span>
									<b>{other.name}</b>
									<small>{packFigures(other)}</small>
								</span>
							</button>
						))}
					</Panel>
				) : null}
				<Panel title="Where it goes">
					<p>
						{isPicturesPack(pack)
							? savedToNote(pack.folder ?? "your Pictures folder")
							: "Into TF2's custom folder, in a folder of its own. Uninstall removes only that folder."}
					</p>
				</Panel>
				{mod ? <ModPanels mod={mod} /> : null}
				{art && !mod ? <PictureCredits pack={pack} /> : null}
			</Frame>
			{controls.dialog}
		</>
	);
}

export function DownloadPage({
	item,
	loading,
	lost,
	onBack,
	onOpen,
	packs,
	progress,
	tf2Found,
}: {
	item: string;
	loading: boolean;
	/** The list couldn't be read from titan.tf. */
	lost: boolean;
	onBack: () => void;
	onOpen: (key: string) => void;
	packs: PackView[];
	progress: Partial<Record<string, ProgressEvent>>;
	tf2Found: boolean;
}) {
	const pack = packs.find((p) => p.key === item);
	if (pack) {
		return (
			<PackPage
				key={item}
				onBack={onBack}
				onOpen={onOpen}
				pack={pack}
				packs={packs}
				progress={progress[item]}
				tf2Found={tf2Found}
			/>
		);
	}
	return (
		<PageBody className="dl-page pt-6">
			<BackLink onBack={onBack} />
			{loading ? (
				<Skeleton className="aspect-[21/8] rounded-3xl" />
			) : (
				<p className="dl-empty">
					{lost
						? "This download shows here once titan.tf answers."
						: "This download is not on Titan any more."}
				</p>
			)}
		</PageBody>
	);
}
