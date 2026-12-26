"use client";

// Chapter I, the seven legends: seven of Titan's best known players, back as
// the season's bosses. While the hunt is open its boss fight comes first
// (children), then one roster of the seven: each legend once, on their team
// colour, with their signature skill and where the fight with them stands.
// Picking one shows them up close (legends-up-close.tsx): beside the roster
// on wide screens, in a bottom drawer on phones.

import { LEGEND_COUNT, type LegendsHunt } from "@hype/contracts/legends-hunt";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { type ReactNode, useState, useSyncExternalStore } from "react";

import { LegendsHuntTime } from "./legends-hunt-time";
import { firstPick, type RosterEntry, rosterEntries } from "./legends-roster";
import { signatureOf } from "./legends-signature";
import { LegendUpClose } from "./legends-up-close";

/** From here the legend up close sits beside the roster, not in a drawer. */
const WIDE = "(min-width: 1100px)";

const subscribeWide = (onChange: () => void) => {
	const query = window.matchMedia(WIDE);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
};

/** True on wide screens; false on the server and on phones. */
function useWide(): boolean {
	return useSyncExternalStore(
		subscribeWide,
		() => window.matchMedia(WIDE).matches,
		() => false
	);
}

/** Share of the pool left, 0 to 100. */
const healthPercent = (health: number, maxHealth: number) =>
	maxHealth > 0
		? Math.min(100, Math.max(0, (Math.max(0, health) / maxHealth) * 100))
		: 0;

/** The tile's last line: the fight with them, or their power before it. */
function TileState({ entry }: { entry: RosterEntry }) {
	const { live } = entry;
	if (!live) {
		return entry.seven ? (
			<span className="rotl-tile-state">Power: {entry.seven.power.name}</span>
		) : null;
	}
	switch (live.status) {
		case "awake":
			return (
				<span className="rotl-tile-state">
					<span className="rotl-tile-flag">
						{entry.front ? "Fighting now" : "Awake"}
					</span>
					<span aria-hidden="true" className="rotl-tile-bar">
						<span
							style={{
								width: `${healthPercent(live.health, live.maxHealth)}%`,
							}}
						/>
					</span>
				</span>
			);
		case "asleep":
			return (
				<span className="rotl-tile-state">
					Wakes <LegendsHuntTime value={live.wakesAt} />
				</span>
			);
		case "beaten":
			return (
				<span className="rotl-tile-state">
					<span className="rotl-tile-flag">Beaten</span>
					{live.finalBlow ? `Final blow: ${live.finalBlow.name}` : null}
				</span>
			);
		default:
			return (
				<span className="rotl-tile-state">
					<span className="rotl-tile-flag">Got away</span>
				</span>
			);
	}
}

/** The tile's skill line: the name of their signature skill (#867). */
function TileSkill({ entry }: { entry: RosterEntry }) {
	const signature = signatureOf(entry.seven?.powerKey);
	return signature ? (
		<span className="rotl-tile-skill">Skill: {signature.name}</span>
	) : null;
}

/** One legend on the roster: a button that shows them up close. */
function RosterTile({
	entry,
	onPick,
	picked,
	wide,
}: {
	entry: RosterEntry;
	onPick: () => void;
	picked: boolean;
	wide: boolean;
}) {
	return (
		<button
			aria-haspopup={wide ? undefined : "dialog"}
			aria-pressed={wide ? picked : undefined}
			className="rotl-tile"
			data-front={entry.front ? "" : undefined}
			data-status={entry.live?.status}
			data-team={entry.team}
			onClick={onPick}
			type="button"
		>
			<span className="rotl-tile-art">
				<span aria-hidden="true" className="rotl-tile-numeral">
					{entry.numeral}
				</span>
				{entry.poster ? (
					// biome-ignore lint/performance/noImgElement: a cut-out with see-through edges, already sized.
					<img
						alt=""
						data-cutout={entry.seven ? "" : undefined}
						decoding="async"
						height={1000}
						loading="lazy"
						src={entry.poster}
						width={640}
					/>
				) : (
					<span aria-hidden="true" className="rotl-tile-initial">
						{entry.name.trim().charAt(0).toUpperCase() || entry.numeral}
					</span>
				)}
			</span>
			<span className="rotl-tile-copy">
				<span className="rotl-tile-name">{entry.name}</span>
				{entry.classLabel ? (
					<span className="rotl-tile-class">{entry.classLabel}</span>
				) : null}
				<TileSkill entry={entry} />
				<TileState entry={entry} />
			</span>
		</button>
	);
}

/** The roster's one line: the count while hunting, else how to use it. */
function rosterLine(hunt: LegendsHunt | null): string {
	if (!hunt) {
		return "Pick one to see them up close, in the loadout they really wear.";
	}
	if (hunt.allBeaten) {
		return `${LEGEND_COUNT} of ${LEGEND_COUNT} beaten. Every legend is home.`;
	}
	const beaten = hunt.legends.filter((l) => l.status === "beaten").length;
	return `${beaten} of ${LEGEND_COUNT} beaten. Beat all seven and the crest flies.`;
}

/** The chapter's title: the story, the open fight, or the won one. */
function ChapterTitle({ hunt }: { hunt: LegendsHunt | null }) {
	if (hunt?.allBeaten) {
		return "Seven legends came back. You beat them all.";
	}
	if (hunt) {
		return "Seven legends are back. Knock them down.";
	}
	return (
		<>
			Seven <mark className="rotl-tag">legends</mark> are back
		</>
	);
}

/**
 * Chapter I of the update page. `hunt` turns the roster live while Defeat
 * the 7 Legends is open, and `children` (the boss fight) go between the
 * title and the roster.
 */
export function LegendsSeven({
	children,
	hunt = null,
}: {
	children?: ReactNode;
	hunt?: LegendsHunt | null;
}) {
	const entries = rosterEntries(hunt);
	const [pickedKey, setPickedKey] = useState(() => firstPick(entries));
	const [sheetOpen, setSheetOpen] = useState(false);
	const wide = useWide();
	const picked = entries.find((e) => e.key === pickedKey) ?? entries[0];
	const hunting = hunt !== null;

	const pick = (key: string) => {
		setPickedKey(key);
		if (!window.matchMedia(WIDE).matches) {
			setSheetOpen(true);
		}
	};

	return (
		<section
			aria-labelledby="rotl-seven-title"
			className="rotl-seven"
			data-hunt={hunting ? "" : undefined}
			id="legends"
		>
			<div className="rotl-seven-inner">
				<header className="rotl-seven-head">
					<p className="rotl-chapter-kicker">
						<span className="rotl-numeral">I</span> The seven legends
					</p>
					<h2 className="rotl-band-title" id="rotl-seven-title">
						<ChapterTitle hunt={hunt} />
					</h2>
					{hunting ? null : (
						<p className="rotl-seven-lede">
							Seven of the biggest names in Titan history return this winter as
							bosses, each in the loadout they really wear and each with a power
							of their own.
						</p>
					)}
				</header>

				{children}

				<div className="rotl-roster">
					<div className="rotl-roster-head">
						<h3 className="rotl-roster-title">
							{hunting ? "All seven" : "Meet the seven"}
						</h3>
						<p className="rotl-roster-line">{rosterLine(hunt)}</p>
					</div>
					<div className="rotl-roster-layout">
						<ol aria-label="The seven legends" className="rotl-roster-grid">
							{entries.map((entry) => (
								<li key={entry.key}>
									<RosterTile
										entry={entry}
										onPick={() => pick(entry.key)}
										picked={entry.key === picked?.key}
										wide={wide}
									/>
								</li>
							))}
						</ol>
						{picked ? (
							<div className="rotl-roster-panel">
								<LegendUpClose entry={picked} live3d={wide} />
							</div>
						) : null}
					</div>
				</div>
			</div>

			{picked ? (
				<BottomSheet
					onOpenChange={setSheetOpen}
					open={sheetOpen && !wide}
					title={picked.name}
				>
					<SheetBody className="px-3 pt-1 pb-6">
						<div className="rotl rotl-portal">
							<LegendUpClose
								entry={picked}
								inSheet
								live3d={sheetOpen && !wide}
							/>
						</div>
					</SheetBody>
				</BottomSheet>
			) : null}
		</section>
	);
}
