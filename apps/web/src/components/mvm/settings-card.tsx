"use client";

// The mission's own settings (#919, #1303): name, map, money, respawn, and in
// a fold the #base template files, its own templates and other keys.

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { cn } from "@hype/ui/lib/utils";

import { MapPicture } from "@/components/servers/map-picture";
import { moveMission } from "@/lib/mvm/map-spots";
import { type Mission, STOCK_BASES, STOCK_MVM_MAPS } from "@/lib/mvm/mission";

import { CheckedField } from "./check-notes";
import { ChipField, TypedName } from "./chip-field";
import { Fold, KvField, TextField, ToggleField } from "./fields";
import { NumberField } from "./number-field";
import { FieldLabel } from "./options/field-label";
import { KeyFields } from "./options/key-fields";
import { RafmodStatus } from "./rafmod-status";

/** The mission settings that have a place above the search. */
const OWN_KEYS: ReadonlySet<string> = new Set([
	"advanced",
	"canbotsattackwhileinspawnroom",
	"eventpopfile",
	"fixedrespawnwavetime",
	"iseventpopfile",
	"respawnwavetime",
	"startingcurrency",
	"templates",
]);

const isStockMap = (map: string) =>
	(STOCK_MVM_MAPS as readonly string[]).includes(map);
const isStockBase = (base: string) =>
	(STOCK_BASES as readonly string[]).includes(base);

/** "mvm_ghost_town" to "Ghost Town". */
const mapLabel = (map: string) =>
	map
		.replace("mvm_", "")
		.split("_")
		.map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
		.join(" ");

/** Valve's maps as pictures; any other map by its name. */
function MapField({
	map,
	onChange,
}: {
	map: string;
	onChange: (map: string) => void;
}) {
	const other = map.trim() !== "" && !isStockMap(map);
	return (
		<fieldset className="grid min-w-0 gap-2" data-map-picker="">
			<legend className="mb-2">
				<FieldLabel group="map" label="Map" />
			</legend>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{STOCK_MVM_MAPS.map((stock) => {
					const on = map === stock;
					return (
						<button
							aria-pressed={on}
							className={cn(
								"grid min-w-0 overflow-hidden rounded-xl text-left transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring",
								on
									? "bg-brand/20 ring-2 ring-brand"
									: "bg-tint hover:bg-tint-strong"
							)}
							key={stock}
							onClick={() => onChange(stock)}
							type="button"
						>
							<MapPicture className="aspect-video w-full" map={stock} />
							<span className="truncate px-2.5 py-2 font-medium text-sm">
								{mapLabel(stock)}
							</span>
						</button>
					);
				})}
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{other ? (
					<span className="rounded-lg bg-brand/20 px-2.5 py-1.5 font-medium text-sm ring-2 ring-brand">
						{map}
					</span>
				) : null}
				<TypedName label="Another map" onAdd={onChange} />
			</div>
		</fieldset>
	);
}

/** The #base lines: TF2's own files as switches, others as chips. */
function BasesField({
	bases,
	onChange,
}: {
	bases: readonly string[];
	onChange: (bases: string[]) => void;
}) {
	const others = bases.filter((base) => !isStockBase(base));
	const setBase = (base: string, on: boolean) =>
		onChange(
			on
				? [
						...STOCK_BASES.filter((b) => b === base || bases.includes(b)),
						...others,
					]
				: bases.filter((b) => b !== base)
		);
	return (
		<div className="grid gap-4">
			<FieldLabel
				group="files"
				hint="TF2's ready robots come from the first two."
				label="Robot files the server reads"
			/>
			<div className="grid gap-3 sm:grid-cols-2">
				{STOCK_BASES.map((base) => (
					<ToggleField
						checked={bases.includes(base)}
						key={base}
						label={base}
						onChange={(on) => setBase(base, on)}
					/>
				))}
			</div>
			<ChipField
				addLabel="Another file"
				group="files"
				label="Other files on the server"
				onChange={(more) =>
					onChange([...STOCK_BASES.filter((b) => bases.includes(b)), ...more])
				}
				options={[]}
				value={others}
			/>
		</div>
	);
}

export function SettingsCard({
	mission,
	onChange,
}: {
	mission: Mission;
	onChange: (mission: Mission) => void;
}) {
	const set = (patch: Partial<Mission>) => onChange({ ...mission, ...patch });
	const templateNames = mission.templates.map((node) => node.key);
	return (
		<Card>
			<CardHeader>
				<CardTitle>Mission</CardTitle>
				<CardDescription>
					The server loads it as a .pop file named after the map.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid min-w-0 gap-6">
				<TextField
					group="name"
					label="Mission name"
					onChange={(name) => set({ name })}
					value={mission.name}
				/>
				<CheckedField field="map">
					<MapField
						map={mission.map}
						onChange={(map) => onChange(moveMission(mission, map))}
					/>
				</CheckedField>
				<div className="grid gap-4 sm:grid-cols-2">
					<NumberField
						group="money"
						label="Starting credits"
						onChange={(startingCurrency) => set({ startingCurrency })}
						range={{ min: 0, step: 50 }}
						slider={{ max: 5000, min: 0, step: 50 }}
						value={mission.startingCurrency}
					/>
					<NumberField
						group="timer"
						hint="Seconds."
						label="Respawn time"
						onChange={(respawnWaveTime) => set({ respawnWaveTime })}
						slider={{ max: 30, min: 0, step: 1 }}
						value={mission.respawnWaveTime}
					/>
				</div>
				<div className="grid gap-3 sm:grid-cols-2">
					<ToggleField
						checked={mission.fixedRespawnWaveTime}
						group="timer"
						hint="Players always wait the full respawn time."
						label="Fixed respawn time"
						onChange={(fixedRespawnWaveTime) => set({ fixedRespawnWaveTime })}
					/>
					<ToggleField
						checked={mission.canBotsAttackInSpawn}
						group="fight"
						label="Robots attack from their spawn"
						onChange={(canBotsAttackInSpawn) => set({ canBotsAttackInSpawn })}
					/>
					<ToggleField
						checked={mission.advanced}
						group="boss"
						hint="Shown as an Advanced mission in the mission list."
						label="Advanced"
						onChange={(advanced) => set({ advanced })}
					/>
					<ToggleField
						checked={mission.eventHalloween}
						group="halloween"
						label="Halloween mission"
						onChange={(eventHalloween) => set({ eventHalloween })}
					/>
				</div>
				<RafmodStatus
					needsRafmod={mission.needsRafmod}
					onChange={(needsRafmod) => set({ needsRafmod })}
				/>
				<section className="grid gap-2">
					<FieldLabel
						group="other"
						hint="Sentry buster rules, extra spawn points, custom weapons, player rules and everything else a mission can have."
						label="More mission settings"
					/>
					<CheckedField field="extra">
						<KeyFields
							block="schedule"
							nodes={mission.extra}
							onChange={(extra) => set({ extra })}
							own={OWN_KEYS}
						/>
					</CheckedField>
				</section>
				<Fold count={mission.templates.length} title="Templates and files">
					<BasesField
						bases={mission.bases}
						onChange={(bases) => set({ bases })}
					/>
					<KvField
						group="template"
						hint={
							templateNames.length > 0
								? `Templates: ${templateNames.join(", ")}`
								: "Your own robot templates, one block each. They show in the robot grid."
						}
						label="Templates"
						nodes={mission.templates}
						onChange={(templates) => set({ templates })}
						rows={6}
					/>
				</Fold>
			</CardContent>
		</Card>
	);
}
