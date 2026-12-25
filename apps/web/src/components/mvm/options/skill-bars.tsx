"use client";

// How well a robot plays (#1618), as bars that fill up with the skill.

import { cn } from "@hype/ui/lib/utils";

import { SKILLS } from "@/lib/mvm/mission";

/** Decoration: the skill's name stands beside it. */
export function SkillBars({ level }: { level: number }) {
	return (
		<span
			aria-hidden
			className="flex size-6 shrink-0 items-end justify-center gap-0.5 rounded-md bg-sky-500/15 p-1 text-sky-700 dark:text-sky-300"
		>
			{SKILLS.map((skill, at) => (
				<span
					className={cn(
						"w-0.75 rounded-full bg-current",
						at >= level && "opacity-25"
					)}
					key={skill}
					style={{ height: `${40 + at * 20}%` }}
				/>
			))}
		</span>
	);
}
