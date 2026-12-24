import { roleMarksFor } from "@hype/contracts/role-marks";
import { PlayerMarks } from "@hype/site/components/social/player-marks";
import { RoleMark } from "@hype/site/components/social/role-mark";
import { cn } from "cn";

import { accountRole, hasOwnPlus } from "../lib/account-role";
import type { Account } from "../lib/types";

/**
 * Every symbol you have beside your name (#1502, #766), as on the website
 * (apps/web/src/components/site/my-marks.tsx): staff star, Titan+ heart,
 * Contributor diamond, each with its name in the tooltip.
 */
export function MyMarks({
	className,
	me,
}: {
	className?: string;
	me: Account;
}) {
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1 empty:hidden",
				className
			)}
		>
			{roleMarksFor(accountRole(me), hasOwnPlus(me)).map((kind) => (
				<RoleMark key={kind} kind={kind} />
			))}
			<PlayerMarks player={{ contributor: me.contributor }} />
		</span>
	);
}
