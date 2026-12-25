"use client";

import type { DesignerKindId } from "@hype/contracts/workshop-designer";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	AtSignIcon,
	AudioLinesIcon,
	AwardIcon,
	BadgeIcon,
	BoneIcon,
	CircleUserRoundIcon,
	CrossIcon,
	DoorOpenIcon,
	EyeIcon,
	FlameIcon,
	GhostIcon,
	HammerIcon,
	HouseIcon,
	LogInIcon,
	LogOutIcon,
	type LucideIcon,
	MegaphoneIcon,
	MessageCircleIcon,
	MessageSquareTextIcon,
	MusicIcon,
	PaintBucketIcon,
	PaletteIcon,
	QuoteIcon,
	RectangleHorizontalIcon,
	ScanTextIcon,
	SeparatorVerticalIcon,
	ShieldIcon,
	SkullIcon,
	SmileIcon,
	TagIcon,
	TrophyIcon,
	TypeIcon,
	WindIcon,
	WrenchIcon,
	ZapIcon,
} from "lucide-react";
import { useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";

import { kindGroups } from "./kind-search";

/** One icon per kind: a new kind does not compile without one. */
const KIND_ICON: Record<DesignerKindId, LucideIcon> = {
	"avatar-frame": CircleUserRoundIcon,
	badge: AwardIcon,
	"battle-call": MegaphoneIcon,
	"building-title": HammerIcon,
	"charge-reaction": ShieldIcon,
	"chat-bubble": MessageCircleIcon,
	"chat-dye": MessageSquareTextIcon,
	"dead-tag": SkullIcon,
	"death-card": QuoteIcon,
	"death-cry": GhostIcon,
	"death-ragdoll": BoneIcon,
	"dispenser-theme": AudioLinesIcon,
	emote: SmileIcon,
	"gravestone-message": CrossIcon,
	"hud-title": ScanTextIcon,
	"join-message": LogInIcon,
	"join-team-message": DoorOpenIcon,
	"leave-message": LogOutIcon,
	"medic-cry": ZapIcon,
	"mention-sound": AtSignIcon,
	"name-dye": PaletteIcon,
	"name-style": TypeIcon,
	"name-tag": TagIcon,
	nameplate: RectangleHorizontalIcon,
	"paint-can": PaintBucketIcon,
	"prefix-divider": SeparatorVerticalIcon,
	rem: TrophyIcon,
	"spawn-music": HouseIcon,
	"spectator-tag": EyeIcon,
	"taunt-reaction": MusicIcon,
	title: BadgeIcon,
	trail: WindIcon,
	"ubercharge-reaction": FlameIcon,
	"upgrade-music": WrenchIcon,
};

/** What to make: every kind by group, with its icon, and a search. */
export function KindPicker({
	current,
	onPick,
}: {
	current: DesignerKindId;
	onPick: (id: DesignerKindId) => void;
}) {
	const [search, setSearch] = useState("");
	const groups = kindGroups(search);
	return (
		<div className="space-y-4">
			<SearchField
				className="w-full sm:max-w-xs"
				label="Search item types"
				onChange={setSearch}
				placeholder="Search item types"
				value={search}
			/>
			{groups.map((group) => (
				<fieldset key={group.id}>
					<legend className="mb-2 font-medium text-muted-foreground text-sm">
						{group.label}
					</legend>
					<div className="flex flex-wrap gap-1.5">
						{group.kinds.map((kind) => {
							const Icon = KIND_ICON[kind.id];
							return (
								<button
									aria-pressed={kind.id === current}
									className={cn(
										"flex items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring",
										kind.id === current
											? "bg-brand font-semibold text-brand-foreground"
											: "bg-tint hover:bg-tint-strong"
									)}
									key={kind.id}
									onClick={() => onPick(kind.id)}
									type="button"
								>
									<Icon aria-hidden className="size-4 shrink-0" />
									{kind.label}
								</button>
							);
						})}
					</div>
				</fieldset>
			))}
			{groups.length === 0 ? (
				<div
					className="flex flex-wrap items-center gap-3 text-muted-foreground text-sm"
					role="status"
				>
					<p>No item type matches "{search.trim()}".</p>
					<Button
						onClick={() => setSearch("")}
						size="sm"
						type="button"
						variant="secondary"
					>
						Show all types
					</Button>
				</div>
			) : null}
		</div>
	);
}
