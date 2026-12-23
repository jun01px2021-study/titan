// The Downloads page's top bar (title, search, Grid, List, Compact), the bar
// of what is running right now, and the frame of a section. The Mods page has
// the same view switch.

import { PackIcon } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import {
	CheckIcon,
	LayoutGridIcon,
	ListIcon,
	Rows4Icon,
	SearchIcon,
	XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { formatNumber } from "../lib/format";
import { packSize, sizeText } from "../lib/pack-look";
import { cardArt } from "../lib/pictures-art";
import type { PackView, ProgressEvent } from "../lib/types";
import type { ViewMode } from "../lib/view-mode";
import { DlButton } from "./download-item";
import { Picture } from "./picture";

const VIEWS = [
	{ icon: LayoutGridIcon, label: "Grid", mode: "grid" },
	{ icon: ListIcon, label: "List", mode: "list" },
	{ icon: Rows4Icon, label: "Compact", mode: "compact" },
] as const;

export function ViewSwitch({
	onView,
	view,
}: {
	onView: (mode: ViewMode) => void;
	view: ViewMode;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a set of toggle buttons, not a form fieldset
		<div aria-label="View" className="dl-views" role="group">
			{VIEWS.map(({ icon: Icon, label, mode }) => (
				<button
					aria-label={`${label} view`}
					aria-pressed={view === mode}
					key={mode}
					onClick={() => onView(mode)}
					title={`${label} view`}
					type="button"
				>
					<Icon aria-hidden="true" />
					<span>{label}</span>
				</button>
			))}
		</div>
	);
}

export function DownloadsTop({
	onSearch,
	onView,
	search,
	view,
}: {
	onSearch: (text: string) => void;
	onView: (mode: ViewMode) => void;
	search: string;
	view: ViewMode;
}) {
	return (
		<header className="dl-top">
			<h1 className="dl-title">Downloads</h1>
			<label className="dl-search">
				<SearchIcon aria-hidden="true" />
				<input
					aria-label="Search packs"
					onChange={(event) => onSearch(event.target.value)}
					placeholder="Search packs"
					type="search"
					value={search}
				/>
			</label>
			<ViewSwitch onView={onView} view={view} />
		</header>
	);
}

/** Logos shown in the bar; the rest are in the count. */
const STACK = 5;

/** Bytes done and to do, for the packs that run and those that wait. */
function totals(
	packs: PackView[],
	progress: Partial<Record<string, ProgressEvent>>
) {
	let done = 0;
	let total = 0;
	for (const pack of packs) {
		const event = progress[pack.key];
		if (event && event.bytesTotal > 0 && event.phase !== "failed") {
			done += event.bytesDone;
			total += event.bytesTotal;
		} else if (pack.status === "not_installed") {
			// An update's size is only known once it starts.
			total += packSize(pack);
		}
	}
	return { done, total };
}

export function Activity({
	onStop,
	packs,
	progress,
}: {
	onStop: () => void;
	/** The packs that run or wait, in order. */
	packs: PackView[];
	progress: Partial<Record<string, ProgressEvent>>;
}) {
	if (packs.length === 0) {
		return null;
	}
	const { done, total } = totals(packs, progress);
	const checking = packs.every((p) => progress[p.key]?.phase === "verifying");
	const count = `${formatNumber(packs.length)} pack${packs.length === 1 ? "" : "s"}`;
	return (
		<section aria-label="Running now" className="dl-activity">
			<div aria-hidden="true" className="dl-stack">
				{packs.slice(0, STACK).map((pack) => {
					const art = cardArt(pack.key);
					return art ? (
						<Picture alt="" key={pack.key} size={[256, 256]} src={art.logo} />
					) : (
						<span className="[&_svg]:size-full" key={pack.key}>
							<PackIcon name={pack.name} pack={pack.key} />
						</span>
					);
				})}
			</div>
			<div className="dl-grow">
				<div className="dl-line">
					<b>
						{checking ? "Checking" : "Installing"} {count}
					</b>
					{total > 0 && !checking ? (
						<span>
							{sizeText(done)} of {sizeText(total)}
						</span>
					) : null}
				</div>
				<Progress
					aria-label="All downloads"
					className="dl-bar"
					value={total > 0 ? (done / total) * 100 : null}
				/>
			</div>
			<DlButton
				icon={<XIcon />}
				label="Cancel all"
				look="danger"
				onClick={onStop}
			/>
		</section>
	);
}

/** The class that lays out a list of items in each view. */
export const LAYOUT: Record<ViewMode, string> = {
	compact: "dl-tiles",
	grid: "dl-grid",
	list: "dl-rows",
};

export function DownloadsSection({
	action,
	big,
	blurb,
	children,
	title,
	view,
}: {
	action?: ReactNode;
	big?: boolean;
	blurb: string;
	children: ReactNode;
	title: string;
	view: ViewMode;
}) {
	return (
		<section aria-label={title} className="dl-section" data-view={view}>
			<div className="dl-sec">
				<div>
					<h2>{title}</h2>
					<p>{blurb}</p>
				</div>
				{action}
			</div>
			<div className={LAYOUT[view]} data-big={big ? "" : undefined}>
				{children}
			</div>
		</section>
	);
}

export const AllInstalled = () => (
	<span className="dl-done">
		<CheckIcon aria-hidden="true" />
		All installed
	</span>
);
