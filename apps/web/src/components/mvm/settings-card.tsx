"use client";

// The mission's own settings (#919): name, map, money, respawn, the #base
// template files, its own templates, and rafmod.

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";

import { type Mission, STOCK_BASES, STOCK_MVM_MAPS } from "@/lib/mvm/mission";

import {
	KvField,
	ListField,
	PickField,
	TextField,
	ToggleField,
} from "./fields";

const OTHER_MAP = "other";
const MAP_OPTIONS = [
	...STOCK_MVM_MAPS.map((map) => ({ label: map, value: map })),
	{ label: "Another map", value: OTHER_MAP },
];

const isStockMap = (map: string) =>
	(STOCK_MVM_MAPS as readonly string[]).includes(map);
const isStockBase = (base: string) =>
	(STOCK_BASES as readonly string[]).includes(base);

export function SettingsCard({
	mission,
	onChange,
}: {
	mission: Mission;
	onChange: (mission: Mission) => void;
}) {
	const set = (patch: Partial<Mission>) => onChange({ ...mission, ...patch });
	const stockMap = isStockMap(mission.map);
	const otherBases = mission.bases.filter((base) => !isStockBase(base));
	const setBase = (base: string, on: boolean) =>
		set({
			bases: on
				? [
						...STOCK_BASES.filter(
							(b) => b === base || mission.bases.includes(b)
						),
						...otherBases,
					]
				: mission.bases.filter((b) => b !== base),
		});
	const templateNames = mission.templates.map((node) => node.key);
	return (
		<Card>
			<CardHeader>
				<CardTitle>Mission</CardTitle>
				<CardDescription>
					The server loads it as a .pop file named after the map.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4">
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					<TextField
						label="Mission name"
						onChange={(name) => set({ name })}
						value={mission.name}
					/>
					<PickField
						label="Map"
						onChange={(value) => set({ map: value === OTHER_MAP ? "" : value })}
						options={MAP_OPTIONS}
						value={stockMap ? mission.map : OTHER_MAP}
					/>
					{stockMap ? null : (
						<TextField
							label="Map name"
							onChange={(map) => set({ map: map.trim() })}
							placeholder="mvm_example_rc1"
							value={mission.map}
						/>
					)}
					<TextField
						label="Starting credits"
						numeric
						onChange={(startingCurrency) => set({ startingCurrency })}
						value={mission.startingCurrency}
					/>
					<TextField
						label="Respawn wave time (s)"
						numeric
						onChange={(respawnWaveTime) => set({ respawnWaveTime })}
						value={mission.respawnWaveTime}
					/>
				</div>
				<div className="grid gap-3 sm:grid-cols-2">
					<ToggleField
						checked={mission.fixedRespawnWaveTime}
						hint="Players always wait the full respawn time."
						label="Fixed respawn time"
						onChange={(fixedRespawnWaveTime) => set({ fixedRespawnWaveTime })}
					/>
					<ToggleField
						checked={mission.canBotsAttackInSpawn}
						label="Robots attack from their spawn"
						onChange={(canBotsAttackInSpawn) => set({ canBotsAttackInSpawn })}
					/>
					<ToggleField
						checked={mission.advanced}
						hint="Shown as an Advanced mission in the mission list."
						label="Advanced"
						onChange={(advanced) => set({ advanced })}
					/>
					<ToggleField
						checked={mission.eventHalloween}
						label="Halloween mission"
						onChange={(eventHalloween) => set({ eventHalloween })}
					/>
					<ToggleField
						checked={mission.needsRafmod}
						hint="Uses keys only the sigsegv-mvm extension (20250703 or newer) reads. The .pop says so on its first line."
						label="Needs rafmod"
						onChange={(needsRafmod) => set({ needsRafmod })}
					/>
				</div>
				<fieldset className="grid gap-3">
					<legend className="mb-1.5 font-medium text-sm">
						Template files (#base)
					</legend>
					<div className="grid gap-3 sm:grid-cols-2">
						{STOCK_BASES.map((base) => (
							<ToggleField
								checked={mission.bases.includes(base)}
								key={base}
								label={base}
								onChange={(on) => setBase(base, on)}
							/>
						))}
					</div>
					<ListField
						hint="Other files on the server, split by commas"
						label="More #base files"
						onChange={(more) =>
							set({
								bases: [
									...STOCK_BASES.filter((b) => mission.bases.includes(b)),
									...more,
								],
							})
						}
						placeholder="robot_gatebot.pop"
						value={otherBases}
					/>
				</fieldset>
				<KvField
					hint={
						templateNames.length > 0
							? `Templates: ${templateNames.join(", ")}`
							: "Your own robot templates, one block each, used by a robot's Template field."
					}
					label="Templates"
					nodes={mission.templates}
					onChange={(templates) => set({ templates })}
					rows={6}
				/>
				<KvField
					hint="AddSentryBusterWhenDamageDealtExceeds, PeriodicSpawn and rafmod's mission keys such as ExtraSpawnPoint or PointTemplates."
					label="Other mission keys"
					nodes={mission.extra}
					onChange={(extra) => set({ extra })}
				/>
			</CardContent>
		</Card>
	);
}
