"use client";

import {
	SPONSORED_SETTINGS,
	type SponsoredServerPanel,
	type SponsoredSetting,
	type SponsoredSettingValue,
	sponsoredSettingProblem,
} from "@hype/contracts/sponsored-server-panel";
import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { api } from "@/lib/api-client";

import { sponsoredApi, useSavePanel } from "./panel-queries";
import {
	changedSettings,
	type SettingsDraft,
	standardText,
} from "./settings-model";

const STANDARD = "standard";

function SettingField({
	disabled,
	onChange,
	saved,
	setting,
	value,
}: {
	disabled: boolean;
	onChange: (value: string | null) => void;
	saved: SponsoredSettingValue;
	setting: SponsoredSetting;
	/** Null: the standard value. */
	value: string | null;
}) {
	const id = useId();
	const standard = standardText(setting, saved.standard);
	const problem =
		value === null || value === saved.own
			? null
			: sponsoredSettingProblem(setting.name, value);
	return (
		<Field data-invalid={problem ? true : undefined}>
			<FieldLabel htmlFor={id}>{setting.label}</FieldLabel>
			{setting.kind === "switch" ? (
				<OptionSelect
					disabled={disabled}
					id={id}
					onValueChange={(next) => onChange(next === STANDARD ? null : next)}
					options={[
						{ label: standard, value: STANDARD },
						{ label: "On", value: "1" },
						{ label: "Off", value: "0" },
					]}
					value={value ?? STANDARD}
				/>
			) : (
				<Input
					aria-invalid={problem ? true : undefined}
					autoComplete="off"
					disabled={disabled}
					id={id}
					inputMode="numeric"
					maxLength={4}
					onChange={(e) => onChange(e.target.value.trim() || null)}
					placeholder={standard}
					value={value ?? ""}
				/>
			)}
			{problem ? <FieldError>{problem}</FieldError> : null}
			<FieldDescription>
				{setting.hint}
				{setting.kind === "number"
					? ` In ${setting.unit}; leave it empty for the standard value.`
					: ""}
			</FieldDescription>
		</Field>
	);
}

/** The game settings an owner can change on their own server. */
export function SponsoredSettingsPanel({
	server,
}: {
	server: SponsoredServerPanel;
}) {
	const [draft, setDraft] = useState<SettingsDraft>({});
	const { ok, values } = changedSettings(server.settings, draft);
	const save = useSavePanel(server.id, {
		done: () => "Settings saved. They count from the next map change.",
		failed: "Could not save the settings",
		request: (changes: typeof values) =>
			api.put<SponsoredServerPanel>(sponsoredApi(server.id, "/settings"), {
				revision: server.settingsRevision,
				values: changes,
			}),
	});
	if (!server.template) {
		return (
			<Panel aria-label="Settings">
				<PanelTitle title="Settings" />
				<p className="mt-2 text-muted-foreground text-sm">
					Pick a template first. A server on its own setup does not read the
					settings of this page.
				</p>
			</Panel>
		);
	}
	const savedOf = new Map(server.settings.map((item) => [item.name, item]));
	return (
		<Panel aria-label="Settings">
			<PanelTitle
				hint="For this server only. They count from the next map change; a map with its own rule keeps it."
				title="Settings"
			/>
			<form
				className="mt-4 space-y-5"
				noValidate
				onSubmit={(e) => {
					e.preventDefault();
					if (ok && values.length > 0) {
						save.mutate(values, { onSuccess: () => setDraft({}) });
					}
				}}
			>
				<div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
					{SPONSORED_SETTINGS.map((setting) => {
						const saved = savedOf.get(setting.name);
						const drafted = draft[setting.name];
						return saved ? (
							<SettingField
								disabled={save.isPending}
								key={setting.name}
								onChange={(value) =>
									setDraft((old) => ({ ...old, [setting.name]: value }))
								}
								saved={saved}
								setting={setting}
								value={drafted === undefined ? saved.own : drafted}
							/>
						) : null;
					})}
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						busy={save.isPending}
						disabled={!ok || values.length === 0}
						type="submit"
					>
						Save settings
					</Button>
					{values.length > 0 ? (
						<Button
							disabled={save.isPending}
							onClick={() => setDraft({})}
							type="button"
							variant="outline"
						>
							Undo changes
						</Button>
					) : null}
				</div>
			</form>
		</Panel>
	);
}
