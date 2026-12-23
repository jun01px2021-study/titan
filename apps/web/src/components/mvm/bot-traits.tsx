"use client";

// What a robot can do and how the wave bar shows it (#1303, #1618): the
// game's own robot flags as options with an icon each, and the bar's icons.

import { hudIconFace, hudIconLabel, hudIcons } from "@/lib/mvm/hud-icons";
import type { Bot } from "@/lib/mvm/mission";
import { FLAG_GROUPS } from "@/lib/mvm/robot-flags";
import { classOf } from "@/lib/mvm/robots";

import { SearchedName } from "./chip-field";
import { useMissionScene } from "./mission-scene";
import { FieldLabel } from "./options/field-label";
import { OptionButton } from "./options/option-button";
import { RobotIcon } from "./robot-face";

export type SetBot = (patch: Partial<Bot>) => void;

/** What the robot can and cannot do: the stock Attributes flags. */
export function FlagsField({
	advanced,
	bot,
	set,
}: {
	/** Which half of them: the first settings, or those behind Advanced. */
	advanced: boolean;
	bot: Bot;
	set: SetBot;
}) {
	const groups = FLAG_GROUPS.filter((group) => group.advanced === advanced);
	const toggle = (flag: string) =>
		set({
			attributes: bot.attributes.includes(flag)
				? bot.attributes.filter((other) => other !== flag)
				: [...bot.attributes, flag],
		});
	return (
		<div className="grid @lg:grid-cols-2 gap-x-4 gap-y-5">
			{groups.map((group) => (
				<fieldset className="grid min-w-0 content-start" key={group.title}>
					<legend className="mb-2">
						<FieldLabel group={group.group} label={group.title} />
					</legend>
					<div className="flex flex-wrap gap-1.5">
						{group.flags.map(({ flag, group: family, hint, label }) => (
							<OptionButton
								group={family}
								key={flag}
								label={label}
								on={bot.attributes.includes(flag)}
								onClick={() => toggle(flag)}
								tip={hint}
							/>
						))}
					</div>
				</fieldset>
			))}
		</div>
	);
}

/** The icon the wave bar shows, among those TF2 has for the class. */
export function HudIconField({ bot, set }: { bot: Bot; set: SetBot }) {
	const { templates } = useMissionScene();
	const icons = [
		...new Set([...hudIcons(classOf(bot, templates)), bot.classIcon]),
	].filter(Boolean);
	return (
		<fieldset className="grid min-w-0">
			<legend className="mb-2">
				<FieldLabel
					group="look"
					hint="The picture at the top of the screen."
					label="Icon in the wave bar"
				/>
			</legend>
			<div className="flex flex-wrap items-center gap-1.5">
				<OptionButton
					group="auto"
					label="Default"
					on={bot.classIcon === ""}
					onClick={() => set({ classIcon: "" })}
				/>
				{icons.map((icon) => (
					<OptionButton
						icon={<RobotIcon face={hudIconFace(icon)} size="sm" />}
						key={icon}
						label={hudIconLabel(icon)}
						on={bot.classIcon === icon}
						onClick={() => set({ classIcon: icon })}
					/>
				))}
				<SearchedName
					kind="icon"
					label="Another icon"
					onAdd={(classIcon) => set({ classIcon })}
					picked={[bot.classIcon]}
				/>
			</div>
		</fieldset>
	);
}
