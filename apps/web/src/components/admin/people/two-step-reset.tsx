"use client";

import { highestRole } from "@hype/auth/role-rank";
import type { TeamMember } from "@hype/contracts/staff-people";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldOffIcon, ShieldPlusIcon } from "lucide-react";

import { TEAM_KEY } from "@/components/admin-xp/queries";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { useMe } from "@/hooks/use-me";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/** The words for a lost phone, and for somebody who never set it up. */
const RESET = {
	confirm: "Reset",
	description:
		"First make sure it is really them asking, for example in a voice call. Their app, passkeys and recovery codes stop working, and they are signed out everywhere. They then have 3 days to set it up again before the staff console opens.",
	done: (name: string) => `Two-step sign-in of ${name} is reset`,
	label: "Reset two-step sign-in",
	short: (name: string) => `Reset the two-step sign-in of ${name}`,
} as const;
const ALLOW = {
	confirm: "Allow",
	description:
		"First make sure it is really them asking, for example in a voice call. They are signed out everywhere and have 3 days to add an authenticator app or a passkey.",
	done: (name: string) => `${name} can set up two-step sign-in now`,
	label: "Allow two-step setup",
	short: (name: string) => `Allow ${name} to set up two-step sign-in`,
} as const;

/** The day staff need a second step has come. */
const inForce = (enforceAt: string | null | undefined): boolean =>
	Boolean(enforceAt) && new Date(enforceAt ?? 0).getTime() <= Date.now();

/**
 * Resets a staff member's two-step sign-in after a lost phone (#484), or
 * gives one who missed the deadline time to set it up. Owners only, with a
 * reason, and it asks for the owner's own second step every time. Draws
 * nothing for yourself, for an owner (that is a step on the server), and
 * during the notice for a member who has nothing set up: they still can.
 */
export function TwoStepReset({
	canManage,
	compact = false,
	member,
	viewerId,
}: {
	canManage: boolean;
	/** The table's icon button; else a full-width button with words. */
	compact?: boolean;
	member: TeamMember;
	viewerId: string;
}) {
	const queryClient = useQueryClient();
	const enforceAt = useMe().data?.twoStep?.enforceAt;
	const has = member.grant?.twoStep;
	const words = has ? RESET : ALLOW;
	const reset = useMutation({
		mutationFn: (reason: string) =>
			api.post(`/api/admin/staff/${member.id}/two-step/reset`, { reason }),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async () => {
			toast.success(words.done(member.name));
			await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
		},
	});
	const possible =
		canManage &&
		member.id !== viewerId &&
		(has === true || (has === false && inForce(enforceAt))) &&
		highestRole(member.role) !== "root";
	if (!possible) {
		return null;
	}
	return (
		<ReasonDialog
			confirmLabel={words.confirm}
			description={words.description}
			destructive={has === true}
			onConfirm={(reason) => reset.mutate(reason)}
			title={`${words.short(member.name)}?`}
			trigger={
				compact ? (
					<Button
						aria-label={words.short(member.name)}
						disabled={reset.isPending}
						size="icon-sm"
						variant="ghost"
					/>
				) : (
					<Button
						className="h-10 w-full"
						disabled={reset.isPending}
						variant="secondary"
					/>
				)
			}
		>
			{has ? <ShieldOffIcon /> : <ShieldPlusIcon />}
			{compact ? null : words.label}
		</ReasonDialog>
	);
}
