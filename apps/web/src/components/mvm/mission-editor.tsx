"use client";

// The open mission (#919, #1303): the waves as a strip with the picked wave
// below it, and beside them the mission's settings, its support, its checks and
// its file.
// Every change goes through one history, for undo and redo (#1618).

import { withFix } from "@hype/contracts/mvm/check-fix";
import { useMemo, useState } from "react";
import { moveSpawns } from "@/lib/mvm/arrange";
import { waveAfterStep } from "@/lib/mvm/history";
import { placeWave } from "@/lib/mvm/map-spots";
import {
	type Mission,
	newWave,
	type Wave,
	withNewIds,
} from "@/lib/mvm/mission";
import type { Check } from "@/lib/mvm/mission-checks";
import { withNeededRafmod, withRafmodNeed } from "@/lib/mvm/rafmod-need";
import { insertAfter, moveItem } from "@/lib/mvm/reorder";
import { withStockBases } from "@/lib/mvm/robot-picks";
import { type SettingsTab, tabOfCheck } from "@/lib/mvm/settings-tabs";

import { CheckedField, CheckFixProvider } from "./check-notes";
import { EditBar } from "./edit-bar";
import { MissionRandomize } from "./mission-randomize";
import { MissionSceneProvider, useSceneOf } from "./mission-scene";
import { MissionDrawer, MissionSide, useBeside } from "./mission-side";
import { PieceToolsProvider, usePressedPiece, useReveal } from "./piece";
import { PresetTargetProvider } from "./preset-source";
import { type OpenSettings, OpenSettingsProvider } from "./settings-dialog";
import { ShortcutsHelp } from "./shortcuts-help";
import { CarryLabel, SquadCarryProvider, WaveDrops } from "./squad-carry";
import { SelectBar, SquadSelectionProvider } from "./squad-select";
import { useEditorKeys } from "./use-editor-keys";
import { useGroupActions } from "./use-group-actions";
import { useMissionClipboard } from "./use-mission-clipboard";
import { useMissionHistory } from "./use-mission-history";
import { useSquadCarry } from "./use-squad-carry";
import { useSquadSelection } from "./use-squad-selection";
import { WavePanel } from "./wave-panel";
import { WaveStrip } from "./wave-strip";

export function MissionEditor({
	mission: opened,
	onChange,
}: {
	mission: Mission;
	onChange: (next: Mission) => void;
}) {
	const mission = useMemo(() => withNeededRafmod(opened), [opened]);
	const scene = useSceneOf(mission);
	const [picked, setPicked] = useState<string | null>(null);
	const [said, setSaid] = useState("");
	const [adding, setAdding] = useState(false);
	const [helping, setHelping] = useState(false);
	const [settings, setSettings] = useState<{
		id: string | null;
		tab: SettingsTab;
	}>({ id: null, tab: "robot" });
	const history = useMissionHistory(mission, onChange);
	const beside = useBeside();
	const { waves } = mission;
	const change = (next: Mission) => {
		const after = withRafmodNeed(mission, withStockBases(mission, next));
		history.change(after);
		return after;
	};
	const fix = (check: Check) => {
		if (check.fix) {
			change(withFix(mission, check, check.fix));
		}
	};
	const setWaves = (next: Wave[]) => change({ ...mission, waves: next });
	const at = Math.max(
		0,
		waves.findIndex((other) => other.id === picked)
	);
	const wave = waves[at];
	const isHere = ({ id }: { id: string }) => id === settings.id;
	if (
		settings.id !== null &&
		!(wave?.spawns.some(isHere) || mission.missions.some(isHere))
	) {
		// Gone, or in another wave now: it must not open by itself later.
		setSettings({ ...settings, id: null });
	}
	const add = (next: Wave, after: number) => {
		setWaves(insertAfter(waves, after, next));
		setPicked(next.id);
	};
	const show = (after: Mission | null, words: string) => {
		if (after) {
			setPicked(waveAfterStep(mission, after, wave?.id) ?? null);
			setSaid(words);
		}
	};
	const undo = () => show(history.undo(), "Undone.");
	const redo = () => show(history.redo(), "Redone.");
	const reveal = useReveal();
	const pressed = usePressedPiece();
	const openSettings: OpenSettings = {
		...settings,
		// Closing keeps the tab, so it does not change while it fades out.
		open: (id, tab) =>
			setSettings((old) => ({
				id,
				tab: tab ?? (id === null ? old.tab : "robot"),
			})),
		show: (check) => {
			const { entryId, spawnId, waveId } = check;
			if (waveId) {
				setPicked(waveId);
			}
			const id = spawnId ?? entryId;
			if (id) {
				setSettings({ id, tab: tabOfCheck(check) });
			} else if (waveId) {
				reveal({ id: waveId, kind: "wave" });
			}
		},
	};
	const selection = useSquadSelection(wave);
	const clipboard = useMissionClipboard({
		change,
		mission,
		onDone: (waveId, piece) => {
			setPicked(waveId ?? null);
			reveal(piece);
		},
		place: () => {
			const last = selection.ids.at(-1);
			return last ? { id: last, kind: "spawn" } : pressed.get();
		},
		waveId: wave?.id,
	});
	const { actions, groupOf, moveTo } = useGroupActions({
		change,
		clipboard,
		mission,
		onOpenWave: setPicked,
		onSay: setSaid,
		selection,
	});
	const { carry, grab, label } = useSquadCarry(wave?.id, moveTo);
	/** Along with the squad to the wave beside this one, and on its grip. */
	const send = (id: string, step: -1 | 1) => {
		const to = waves[at + step];
		if (!to) {
			setSaid(`There is no wave ${step < 0 ? "before" : "after"} this one.`);
			return;
		}
		const ids = new Set(groupOf(id));
		change(moveSpawns(mission, ids, { waveId: to.id }));
		setPicked(to.id);
		selection.follow(to.id);
		reveal({ id, kind: "spawn" }, "grip");
		setSaid(`Moved to wave ${at + step + 1}.`);
	};
	const addWave = () => {
		const next = placeWave(newWave(), mission.map);
		add(next, waves.length - 1);
		reveal({ id: next.id, kind: "wave" });
	};
	useEditorKeys({
		actions,
		change,
		clipboard,
		mission,
		onAddRobots: () => setAdding(true),
		onAddWave: addWave,
		onHelp: () => setHelping(true),
		onOpenWave: setPicked,
		pressed,
		redo,
		reveal,
		selection,
		undo,
		wave,
	});
	return (
		<MissionSceneProvider value={scene}>
			<CheckFixProvider value={fix}>
				<PresetTargetProvider mission={mission} onChange={change}>
					<PieceToolsProvider value={clipboard}>
						<OpenSettingsProvider value={openSettings}>
							<SquadSelectionProvider value={selection}>
								<SquadCarryProvider
									value={{
										grab: (id, event) => grab(groupOf(id), event),
										over: carry?.over ?? null,
										send,
									}}
								>
									<div
										className="flex min-w-0 flex-col gap-4"
										{...history.typing}
										{...pressed.on}
									>
										<p className="sr-only" role="status">
											{said}
										</p>
										<EditBar
											canRedo={history.canRedo}
											canSelect={(wave?.spawns.length ?? 0) > 0}
											canUndo={history.canUndo}
											drops={
												carry ? (
													<WaveDrops
														over={carry.over}
														waveId={wave?.id}
														waves={waves}
													/>
												) : null
											}
											onHelp={() => setHelping(true)}
											onPaste={clipboard.paste}
											onRedo={redo}
											onSelect={
												selection.active ? selection.end : selection.start
											}
											onUndo={undo}
											randomize={
												<MissionRandomize
													at={at}
													canUndo={history.canUndo}
													change={change}
													mission={mission}
													onUndo={undo}
													pressed={pressed.get}
													wave={wave}
												/>
											}
											selecting={selection.active}
										>
											<SelectBar
												actions={actions}
												selection={selection}
												waveId={wave?.id}
												waves={waves}
											/>
										</EditBar>
										<div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
											<section
												aria-label="Waves"
												className="@container grid min-w-0 grid-cols-1 gap-4"
											>
												{beside ? null : (
													<MissionDrawer mission={mission} onChange={change} />
												)}
												<CheckedField field="waves">
													<WaveStrip
														onAdd={addWave}
														onOrder={setWaves}
														onSelect={setPicked}
														selected={wave?.id}
														waves={waves}
													/>
												</CheckedField>
												{wave ? (
													<WavePanel
														adding={adding}
														count={waves.length}
														index={at}
														key={wave.id}
														onAdding={setAdding}
														onChange={(next) =>
															setWaves(
																waves.map((other) =>
																	other.id === wave.id ? next : other
																)
															)
														}
														onDuplicate={() => add(withNewIds(wave), at)}
														onMove={(to) => {
															setPicked(wave.id);
															setWaves(moveItem(waves, at, to));
														}}
														onRemove={() => {
															setPicked(
																(waves[at + 1] ?? waves[at - 1])?.id ?? null
															);
															setWaves(
																waves.filter((other) => other.id !== wave.id)
															);
														}}
														wave={wave}
													/>
												) : null}
											</section>
											<MissionSide
												beside={beside}
												mission={mission}
												onChange={change}
											/>
										</div>
									</div>
									<ShortcutsHelp onOpenChange={setHelping} open={helping} />
									{carry ? (
										<CarryLabel count={carry.ids.length} ref={label} />
									) : null}
								</SquadCarryProvider>
							</SquadSelectionProvider>
						</OpenSettingsProvider>
					</PieceToolsProvider>
				</PresetTargetProvider>
			</CheckFixProvider>
		</MissionSceneProvider>
	);
}
