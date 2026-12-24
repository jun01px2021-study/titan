"use client";

import {
	CONFIG_PLUGIN_HINT,
	CONFIG_VALUE_MAX,
	type ConfigPart,
	cleanPlugin,
	isConfigPlugin,
	settingNameProblem,
	settingValueProblem,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Switch } from "@hype/ui/components/switch";
import { PlusIcon, XIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";

import { countLabel } from "@/lib/format";

import {
	removePlugin,
	removeSetting,
	setPlugin,
	setSetting,
} from "./config-draft";

const ICON_BUTTON =
	"grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:size-9";

function RemoveButton({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) {
	return (
		<button
			aria-label={label}
			className={ICON_BUTTON}
			onClick={onClick}
			type="button"
		>
			<XIcon aria-hidden className="size-4" />
		</button>
	);
}

function Problem({ text }: { text: string | null }) {
	return text ? (
		<p className="text-sm text-warning" role="alert">
			{text}
		</p>
	) : null;
}

function AddPlugin({ onAdd }: { onAdd: (name: string) => void }) {
	const id = useId();
	const [name, setName] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const submit = (e: FormEvent) => {
		e.preventDefault();
		const clean = cleanPlugin(name);
		if (!isConfigPlugin(clean)) {
			setProblem(`${CONFIG_PLUGIN_HINT}.`);
			return;
		}
		onAdd(clean);
		setName("");
		setProblem(null);
	};
	return (
		<form className="space-y-2 pt-2" onSubmit={submit}>
			<label className="sr-only" htmlFor={id}>
				Plugin to add
			</label>
			<div className="flex gap-2">
				<Input
					autoComplete="off"
					className="font-mono"
					id={id}
					onChange={(e) => {
						setName(e.target.value);
						setProblem(null);
					}}
					placeholder="disabled/prophunt/prophunt"
					spellCheck={false}
					value={name}
				/>
				<Button disabled={!name.trim()} type="submit" variant="outline">
					<PlusIcon data-icon="inline-start" />
					Add
				</Button>
			</div>
			<Problem text={problem} />
		</form>
	);
}

function AddSetting({
	onAdd,
}: {
	onAdd: (name: string, value: string) => void;
}) {
	const id = useId();
	const [name, setName] = useState("");
	const [value, setValue] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const submit = (e: FormEvent) => {
		e.preventDefault();
		const clean = name.trim();
		const found = settingNameProblem(clean) ?? settingValueProblem(value);
		if (found) {
			setProblem(`${found}.`);
			return;
		}
		onAdd(clean, value);
		setName("");
		setValue("");
		setProblem(null);
	};
	return (
		<form className="space-y-2 pt-2" onSubmit={submit}>
			<div className="flex flex-col gap-2 sm:flex-row">
				<label className="sr-only" htmlFor={`${id}-name`}>
					Setting to add
				</label>
				<Input
					autoComplete="off"
					className="font-mono sm:w-56"
					id={`${id}-name`}
					onChange={(e) => {
						setName(e.target.value);
						setProblem(null);
					}}
					placeholder="mp_timelimit"
					spellCheck={false}
					value={name}
				/>
				<label className="sr-only" htmlFor={`${id}-value`}>
					Its value
				</label>
				<Input
					autoComplete="off"
					className="font-mono"
					id={`${id}-value`}
					maxLength={CONFIG_VALUE_MAX}
					onChange={(e) => {
						setValue(e.target.value);
						setProblem(null);
					}}
					placeholder="Value"
					spellCheck={false}
					value={value}
				/>
				<Button disabled={!name.trim()} type="submit" variant="outline">
					<PlusIcon data-icon="inline-start" />
					Add
				</Button>
			</div>
			<Problem text={problem} />
		</form>
	);
}

/** The plugins of one level: each on or off here, or left to the levels before. */
export function PluginList({
	part,
	canEdit,
	onChange,
}: {
	part: ConfigPart;
	canEdit: boolean;
	onChange: (part: ConfigPart) => void;
}) {
	const id = useId();
	return (
		<div className="space-y-1">
			<h3 className="font-medium text-sm">
				Plugins{" "}
				<span className="font-normal text-muted-foreground">
					{countLabel(part.plugins.length, "plugin")}
				</span>
			</h3>
			{part.plugins.length > 0 ? (
				<ul className="rounded-lg bg-tint px-3 py-1">
					{part.plugins.map((plugin) => {
						const switchId = `${id}-${plugin.name}`;
						return (
							<li
								className="flex min-h-11 items-center gap-3 py-1"
								key={plugin.name}
							>
								<label
									className="min-w-0 flex-1 break-all font-mono text-sm"
									htmlFor={switchId}
								>
									{plugin.name}
								</label>
								<span className="w-8 text-right text-muted-foreground text-xs">
									{plugin.on ? "On" : "Off"}
								</span>
								<Switch
									checked={plugin.on}
									disabled={!canEdit}
									id={switchId}
									onCheckedChange={(on) =>
										onChange(setPlugin(part, plugin.name, on))
									}
								/>
								{canEdit ? (
									<RemoveButton
										label={`Remove ${plugin.name}`}
										onClick={() => onChange(removePlugin(part, plugin.name))}
									/>
								) : null}
							</li>
						);
					})}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					None here: the levels before decide.
				</p>
			)}
			{canEdit ? (
				<AddPlugin onAdd={(name) => onChange(setPlugin(part, name, true))} />
			) : null}
		</div>
	);
}

/** The settings of one level, each with its value. */
export function SettingList({
	part,
	canEdit,
	onChange,
}: {
	part: ConfigPart;
	canEdit: boolean;
	onChange: (part: ConfigPart) => void;
}) {
	const id = useId();
	return (
		<div className="space-y-1">
			<h3 className="font-medium text-sm">
				Settings{" "}
				<span className="font-normal text-muted-foreground">
					{countLabel(part.settings.length, "setting")}
				</span>
			</h3>
			{part.settings.length > 0 ? (
				<ul className="rounded-lg bg-tint px-3 py-1">
					{part.settings.map((setting) => {
						const inputId = `${id}-${setting.name}`;
						const problem = settingValueProblem(setting.value);
						return (
							<li
								className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5"
								key={setting.name}
							>
								<label
									className="min-w-0 basis-full break-all font-mono text-sm sm:basis-56"
									htmlFor={inputId}
								>
									{setting.name}
								</label>
								<Input
									aria-invalid={problem ? true : undefined}
									autoComplete="off"
									className="min-w-0 flex-1 font-mono"
									id={inputId}
									maxLength={CONFIG_VALUE_MAX}
									onChange={(e) =>
										onChange(setSetting(part, setting.name, e.target.value))
									}
									readOnly={!canEdit}
									spellCheck={false}
									value={setting.value}
								/>
								{canEdit ? (
									<RemoveButton
										label={`Remove ${setting.name}`}
										onClick={() => onChange(removeSetting(part, setting.name))}
									/>
								) : null}
							</li>
						);
					})}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					None here: the levels before decide.
				</p>
			)}
			{canEdit ? (
				<AddSetting
					onAdd={(name, value) => onChange(setSetting(part, name, value))}
				/>
			) : null}
		</div>
	);
}
