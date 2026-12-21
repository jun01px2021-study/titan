import { ADMIN_RANK_NAMES, type AdminRank } from "@hype/contracts/admin-xp";
import { CONTRIBUTOR_LEVELS } from "@hype/contracts/contributor-levels";
import { cn } from "@hype/ui/lib/utils";

import {
	adminBadgeKey,
	contributorLevelBadgeKey,
} from "@/components/badges-3d/badge-keys";
import { formatNumber, formatNumberFull } from "@/lib/format";

import { adminLevelLook, contributorStep } from "./level-badge-model";
import { staffBadgeArt } from "./staff-badge-art";

/*
 * One badge per admin rank and level (#1164) and per contributor level
 * (#676), #1240: Designer 2's art (staff-badge-art.ts) picked by the
 * level's key. From 28 px an admin badge carries its level on a plate at
 * its foot, so no two admin levels look alike; below that the chip beside
 * it says the level.
 */

export type StaffLevelBadgeTarget =
	| { kind: "admin"; level?: number; rank: AdminRank }
	| { kind: "contributor"; level: number };

/** "Warden, admin level 7", "Warden admin rank", "Builder, contributor level 3". */
export function staffLevelLabel(target: StaffLevelBadgeTarget): string {
	if (target.kind === "contributor") {
		const step = contributorStep(target.level);
		const name = CONTRIBUTOR_LEVELS[step - 1]?.name ?? "Contributor";
		return `${name}, contributor level ${step}`;
	}
	const look = adminLevelLook(target.rank, target.level);
	const name = ADMIN_RANK_NAMES[look.rank];
	return look.step === null || target.level === undefined
		? `${name} admin rank`
		: `${name}, admin level ${formatNumberFull(Math.floor(target.level))}`;
}

/** The badge's key (badge-keys.ts), which picks its art. */
export const staffLevelBadgeKey = (target: StaffLevelBadgeTarget): string =>
	target.kind === "admin"
		? adminBadgeKey(target.rank, target.level)
		: contributorLevelBadgeKey(target.level);

/** The level on a dark plate across the badge's foot. */
function LevelPlate({ level }: { level: number }) {
	const shown = formatNumber(Math.max(1, Math.floor(level)));
	const width = 9 + shown.length * 6.4;
	return (
		<>
			<rect
				fill="#141821"
				height={13}
				rx={6.5}
				stroke="#f6f9fb"
				strokeOpacity={0.7}
				strokeWidth={0.8}
				width={width}
				x={32 - width / 2}
				y={47}
			/>
			<text
				fill="white"
				fontFamily="var(--font-display), system-ui, sans-serif"
				fontSize={10.5}
				fontWeight={800}
				textAnchor="middle"
				x={32}
				y={57.2}
			>
				{shown}
			</text>
		</>
	);
}

/**
 * An admin or contributor level badge, `size` px square. `decorative` hides
 * it from screen readers where the text beside it already says the level.
 */
export function StaffLevelBadge({
	className,
	decorative = false,
	showNumber,
	size = 40,
	...target
}: StaffLevelBadgeTarget & {
	className?: string;
	decorative?: boolean;
	/** The admin level on the badge; on by default from 28 px. */
	showNumber?: boolean;
	size?: number;
}) {
	const key = staffLevelBadgeKey(target);
	const art = staffBadgeArt(key);
	if (!art) {
		return null;
	}
	const label = staffLevelLabel(target);
	const plate =
		target.kind === "admin" &&
		target.level !== undefined &&
		(showNumber ?? size >= 28);
	return (
		<svg
			aria-hidden={decorative || undefined}
			aria-label={decorative ? undefined : label}
			className={cn(
				"inline-block shrink-0 overflow-visible drop-shadow-[0_1px_1px_rgb(0_0_0/0.25)]",
				className
			)}
			data-badge={key}
			height={size}
			role={decorative ? undefined : "img"}
			viewBox="0 0 64 64"
			width={size}
			xmlns="http://www.w3.org/2000/svg"
		>
			{decorative ? null : <title>{label}</title>}
			<image height={64} href={art} width={64} />
			{plate && target.level !== undefined ? (
				<LevelPlate level={target.level} />
			) : null}
		</svg>
	);
}
