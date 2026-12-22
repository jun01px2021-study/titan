import { Button } from "@hype/ui/components/button";
import { PackIcon } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import { DownloadIcon, RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useConnection } from "../lib/connection";
import { formatNumber } from "../lib/format";
import { diskShares } from "../lib/home";
import { isMod } from "../lib/mods";
import { packSize, packTeam, runningSummary, sizeText } from "../lib/pack-look";
import { canFetchPack } from "../lib/pack-target";
import { cardArt } from "../lib/pictures-art";
import { isActivePhase, useContent, useContentProgress } from "../lib/queries";
import type { PackView, ProgressEvent } from "../lib/types";
import { Figure, HomeCard, OpenPage } from "./home-card";
import { useInstalls } from "./install-provider";
import { isPackRunning } from "./pack-controls";
import { Picture } from "./picture";

const TEAM_COLOUR: Record<ReturnType<typeof packTeam>, string> = {
	blu: "var(--ln-blu)",
	brand: "var(--brand)",
	grn: "var(--ln-grn)",
	red: "var(--ln-red)",
};

/** The disk the packs use, one team-coloured part per pack. */
function DiskBar({ packs }: { packs: readonly PackView[] }) {
	const shares = diskShares(packs);
	if (shares.length === 0) {
		return null;
	}
	return (
		<div
			aria-label={`On disk: ${shares.map((s) => `${s.name} ${sizeText(s.bytes)}`).join(", ")}`}
			className="flex h-2 gap-0.5 overflow-hidden rounded-full"
			role="img"
		>
			{shares.map((s) => (
				<span
					className="h-full min-w-1 first:rounded-l-full last:rounded-r-full"
					key={s.key}
					style={{
						background: TEAM_COLOUR[packTeam(s.key)],
						flexGrow: s.part,
					}}
					title={`${s.name} · ${sizeText(s.bytes)}`}
				/>
			))}
		</div>
	);
}

/** One pack on the card: its logo, name, a line and one button. */
function PackLine({
	action,
	line,
	pack,
}: {
	action: ReactNode;
	line: string;
	pack: PackView;
}) {
	const art = cardArt(pack.key);
	return (
		<div className="flex min-w-0 items-center gap-3 rounded-2xl bg-tint px-3 py-2.5">
			<span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl [&_svg]:size-7">
				{art ? (
					<Picture
						alt=""
						className="size-full object-contain"
						size={[256, 256]}
						src={art.logo}
					/>
				) : (
					<PackIcon name={pack.name} pack={pack.key} />
				)}
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate font-semibold text-[15px]">{pack.name}</p>
				<p className="truncate text-muted-foreground text-sm">{line}</p>
			</div>
			{action}
		</div>
	);
}

/** What the Downloads card shows, from the pack list and the running work. */
function useDownloadsSummary() {
	const content = useContent();
	const progress = useContentProgress();
	const installs = useInstalls();
	const online = useConnection().state === "online";
	const { data } = content;
	// A HUD or mod counts once it is installed; nobody is missing the others.
	const packs = (data?.packs ?? []).filter((p) => p.local || !isMod(p.key));
	const tf2 = Boolean(data?.tf2Found);
	const installed = packs.filter((p) => p.local);
	const updates = packs.filter(
		(p) =>
			p.remote && p.status === "outdated" && !isPackRunning(p, progress[p.key])
	);
	const active = Object.values(progress).filter(
		(event): event is ProgressEvent =>
			Boolean(event) && isActivePhase(event?.phase)
	);
	// Without TF2, only Pictures packs can be updated.
	const toUpdate = updates.filter((p) => canFetchPack(p, tf2));

	let note: string | null = null;
	if (data?.offlineReason) {
		// The banner says what is wrong; a second error here reads as a failed
		// download under the disk bar.
		if (online) {
			note = data.offlineReason;
		} else {
			note =
				installed.length > 0
					? "New updates show here once you're back online."
					: "You can install packs once you're back online.";
		}
	} else if (data && !tf2) {
		note = "TF2 not found. Choose its folder above to install content.";
	}

	return {
		core: packs.find((p) => p.key === "core" && p.remote),
		enqueue: installs.enqueue,
		installed,
		next: toUpdate[0] ?? updates[0],
		note,
		now: runningSummary(
			packs.filter((p) => isPackRunning(p, progress[p.key])),
			active
		),
		packs,
		pending: content.isPending,
		running:
			installs.busy ||
			installs.queued.length > 0 ||
			packs.some((p) => isPackRunning(p, progress[p.key])),
		size: installed.reduce((sum, p) => sum + (p.local?.size ?? 0), 0),
		tf2,
		toUpdate,
		updates,
	};
}

type DownloadsSummary = ReturnType<typeof useDownloadsSummary>;

/** What is being downloaded right now and how far it is. */
function Running({ s }: { s: DownloadsSummary }) {
	return (
		<div className="space-y-1.5">
			<Progress aria-label="All downloads" value={s.now.percent} />
			<p className="truncate font-mono font-semibold text-xs tabular-nums">
				{s.now.line}
			</p>
		</div>
	);
}

/** Nothing installed: the pack every Titan server needs, to install. */
function FirstRun({ s }: { s: DownloadsSummary }) {
	const { core } = s;
	return (
		<>
			<p className="text-muted-foreground text-sm leading-snug">
				{s.note ??
					"Nothing installed yet. Start with the pack every Titan server needs."}
			</p>
			{core ? (
				<PackLine
					action={
						<Button
							className="h-9 shrink-0 rounded-full bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand/90 has-data-[icon=inline-start]:pl-4"
							disabled={s.running || !canFetchPack(core, s.tf2)}
							onClick={() => s.enqueue([core.key])}
						>
							<DownloadIcon data-icon="inline-start" />
							Install
						</Button>
					}
					line={sizeText(packSize(core))}
					pack={core}
				/>
			) : null}
			{s.running ? <Running s={s} /> : null}
		</>
	);
}

/** The line under the figures: progress, the next update, a note or all done. */
function DownloadsStatus({ s }: { s: DownloadsSummary }) {
	const { next } = s;
	if (s.running) {
		return <Running s={s} />;
	}
	if (next) {
		return (
			<>
				<PackLine
					action={
						<Button
							className="h-9 shrink-0 rounded-full px-4 font-semibold"
							disabled={!canFetchPack(next, s.tf2)}
							onClick={() => s.enqueue([next.key])}
							variant="ghost"
						>
							Update
						</Button>
					}
					line="Update ready"
					pack={next}
				/>
				{s.note ? (
					<p className="text-muted-foreground text-sm">{s.note}</p>
				) : null}
			</>
		);
	}
	if (s.note) {
		return <p className="text-muted-foreground text-sm">{s.note}</p>;
	}
	return (
		<p className="text-muted-foreground text-sm">
			{s.installed.length === s.packs.length
				? "Everything is installed and up to date."
				: "Everything you installed is up to date."}
		</p>
	);
}

/** Packs installed, updates waiting, disk used and the disk bar. */
function Installed({ s }: { s: DownloadsSummary }) {
	const count = s.installed.length;
	const waiting = s.updates.length;
	return (
		<>
			<dl className="grid grid-cols-3 gap-2">
				<Figure
					label={count === 1 ? "pack installed" : "packs installed"}
					value={formatNumber(count)}
				/>
				<Figure
					label={waiting === 1 ? "update waiting" : "updates waiting"}
					strong={waiting > 0}
					value={formatNumber(waiting)}
				/>
				<Figure label="on disk" value={sizeText(s.size)} />
			</dl>
			<DiskBar packs={s.packs} />
			<DownloadsStatus s={s} />
		</>
	);
}

/** Installed packs, updates, disk use by pack, and the next pack to get. */
export function DownloadsCard({ onGo }: { onGo: (page: string) => void }) {
	const s = useDownloadsSummary();
	const action =
		s.toUpdate.length > 0 ? (
			<Button
				className="h-9 rounded-full px-4 font-semibold has-data-[icon=inline-start]:pl-4"
				disabled={s.running}
				onClick={() => s.enqueue(s.toUpdate.map((p) => p.key))}
				variant="secondary"
			>
				<RefreshCwIcon data-icon="inline-start" />
				Update all
			</Button>
		) : (
			<OpenPage label="All packs" onClick={() => onGo("downloads")} />
		);

	let body: ReactNode = <Installed s={s} />;
	if (s.pending) {
		body = <Skeleton className="h-28" />;
	} else if (s.installed.length === 0) {
		body = <FirstRun s={s} />;
	}

	return (
		<HomeCard action={action} title="Downloads">
			{body}
		</HomeCard>
	);
}
