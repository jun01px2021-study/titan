"use client";

import type { GuildDetail } from "@hype/contracts/guilds";
import {
	GUILD_DESCRIPTION_MAX,
	type GuildColor,
	type GuildEmblem,
	type GuildJoinMode,
} from "@hype/contracts/guilds-limits";
import type { BannerPattern } from "@hype/contracts/guilds-rules";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useState } from "react";

import { bannerPattern } from "@/components/guilds-hq/banner/banner-model";
import { api } from "@/lib/api-client";

import { PatternPicker } from "./pattern-picker";
import { ColorPicker, EmblemPicker, JoinModePicker } from "./pickers";
import { useGuildAction } from "./use-guild-action";

type Detail = GuildDetail;

const base = (tag: string) => `/api/guilds/${encodeURIComponent(tag)}`;

/**
 * The form of the settings dialog. It is mounted with every opening, so it
 * starts from what is saved: a cancelled change is gone, not sent with the
 * next Save.
 */
function SettingsForm({
	detail,
	onClose,
}: {
	detail: Detail;
	onClose: () => void;
}) {
	const { guild } = detail;
	const [description, setDescription] = useState(guild.description);
	const [color, setColor] = useState(guild.color as GuildColor);
	const [emblem, setEmblem] = useState(guild.emblem as GuildEmblem);
	const flying = bannerPattern(guild);
	const [pattern, setPattern] = useState<BannerPattern>(flying);
	const [joinMode, setJoinMode] = useState<GuildJoinMode>(guild.joinMode);
	const save = useGuildAction(
		() =>
			api.patch(base(guild.tag), {
				color,
				description,
				emblem,
				joinMode,
				// Only a new pick is sent: a guild below level 2 cannot pick one.
				...(pattern === flying ? {} : { pattern }),
			}),
		{ onDone: onClose, success: "Settings saved." }
	);
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				save.mutate();
			}}
		>
			<DialogHeader>
				<DialogTitle>Guild settings</DialogTitle>
			</DialogHeader>
			<Field>
				<FieldLabel htmlFor="guild-settings-description">
					Description
				</FieldLabel>
				<Textarea
					id="guild-settings-description"
					maxLength={GUILD_DESCRIPTION_MAX}
					onChange={(e) => setDescription(e.target.value)}
					rows={3}
					value={description}
				/>
			</Field>
			<EmblemPicker
				color={color}
				name="guild-settings-emblem"
				onChange={setEmblem}
				value={emblem}
			/>
			<ColorPicker
				name="guild-settings-color"
				onChange={setColor}
				value={color}
			/>
			<PatternPicker
				flag={{ ...guild, color, emblem }}
				name="guild-settings-pattern"
				onChange={setPattern}
				value={pattern}
			/>
			<JoinModePicker
				name="guild-settings-join"
				onChange={setJoinMode}
				value={joinMode}
			/>
			<DialogFooter>
				<Button onClick={onClose} type="button" variant="outline">
					Cancel
				</Button>
				<Button busy={save.isPending} type="submit">
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Owner: description, emblem, colour, banner pattern and join mode. */
export function SettingsDialog({ detail }: { detail: Detail }) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger render={<Button size="sm" variant="outline" />}>
				Settings
			</DialogTrigger>
			<DialogContent>
				<SettingsForm detail={detail} onClose={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}
