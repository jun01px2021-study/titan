"use client";

// What its creator can do with an open suggestion (#1825): change it while
// that is allowed, or take it back.
import {
	BALANCE_EDIT_HOURS,
	type BalanceSuggestion,
	isEditable,
} from "@hype/contracts/balance/suggestions";
import { buttonVariants } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { ConfirmButton } from "@/components/core/confirm-button";
import { RelativeTime } from "@/components/site/relative-time";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

export function OwnSuggestion({
	suggestion,
}: {
	suggestion: BalanceSuggestion;
}) {
	const { editableUntil, id } = suggestion;
	const router = useRouter();
	const takeBack = useMutation({
		mutationFn: () =>
			api.delete<BalanceSuggestion>(`/api/balance/suggestions/${id}`),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not take it back")),
		onSettled: () => router.refresh(),
		onSuccess: () => toast.success("You took your suggestion back."),
	});
	const editable = isEditable(suggestion);
	return (
		<div className="flex flex-wrap items-center gap-2">
			{editable ? (
				<Link
					className={buttonVariants({ size: "sm", variant: "outline" })}
					href={`/workshop/balance/${id}/edit` as Route}
				>
					Edit
				</Link>
			) : null}
			<ConfirmButton
				busy={takeBack.isPending}
				confirmLabel="Take it back"
				description="The vote ends now and you can suggest something else. This cannot be undone."
				destructive
				onConfirm={() => takeBack.mutate()}
				title="Take back your suggestion?"
			>
				Take back
			</ConfirmButton>
			<p className="text-muted-foreground text-xs" suppressHydrationWarning>
				{editable ? (
					<RelativeTime date={editableUntil} prefix="Editing ends" />
				) : (
					`You could edit it for ${BALANCE_EDIT_HOURS} hours after you posted it.`
				)}
			</p>
		</div>
	);
}
