"use client";

import {
	BANNER_PATTERNS,
	BANNER_PATTERNS_EARNED,
	type BannerPattern,
	guildLevel,
	patternLevel,
} from "@hype/contracts/guilds-rules";
import { cn } from "@hype/ui/lib/utils";

import {
	GuildBanner,
	PATTERN_LABELS,
} from "@/components/guilds-hq/banner/guild-banner";
import type { GuildFlag } from "@/components/guilds-hq/types";

const PATTERNS: readonly BannerPattern[] = [
	...BANNER_PATTERNS,
	...BANNER_PATTERNS_EARNED,
];

/**
 * The banner's pattern, each drawn on the guild's own banner. A pattern the
 * guild's level does not have yet stands there with the level it needs.
 */
export function PatternPicker({
	flag,
	name,
	onChange,
	value,
}: {
	flag: GuildFlag;
	name: string;
	onChange: (value: BannerPattern) => void;
	value: BannerPattern;
}) {
	const { level } = guildLevel(flag.guildXp ?? 0);
	return (
		<fieldset className="space-y-2">
			<legend className="font-medium text-sm">Banner pattern</legend>
			<div className="flex flex-wrap gap-2">
				{PATTERNS.map((pattern) => {
					const needs = patternLevel(pattern);
					const active = value === pattern;
					const locked = level < needs && !active;
					return (
						<label
							className={cn(
								"text-center",
								locked ? "cursor-not-allowed" : "cursor-pointer"
							)}
							key={pattern}
						>
							<input
								checked={active}
								className="peer sr-only"
								disabled={locked}
								name={name}
								onChange={() => onChange(pattern)}
								type="radio"
								value={pattern}
							/>
							<span className="sr-only">{PATTERN_LABELS[pattern]}</span>
							<span
								aria-hidden
								className="flex h-14 w-11 items-center justify-center rounded-lg bg-tint peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring peer-focus-visible:outline-offset-2 peer-disabled:opacity-50"
							>
								<GuildBanner
									className="w-7"
									flag={{ ...flag, pattern }}
									size="sm"
								/>
							</span>
							{locked ? (
								<span className="mt-1 block text-[11px] text-muted-foreground">
									Level {needs}
								</span>
							) : null}
						</label>
					);
				})}
			</div>
		</fieldset>
	);
}
