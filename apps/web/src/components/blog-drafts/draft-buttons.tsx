"use client";

import {
	BLOG_DRAFTS_HREF,
	BLOG_DRAFTS_PATH,
} from "@hype/contracts/blog-drafts";
import type { BlogDraft } from "@hype/contracts/blog-drafts-schemas";
import { Button } from "@hype/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";

import { ConfirmButton } from "@/components/core/confirm-button";
import { errorToast } from "@/components/social/feedback";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/** Deletes a draft that is not with staff, after a yes. */
export function DeleteDraftButton({
	disabled,
	id,
}: {
	disabled?: boolean;
	id: string;
}) {
	const router = useRouter();
	const remove = useMutation({
		mutationFn: () => api.delete(`${BLOG_DRAFTS_PATH}/${id}`),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success("Draft deleted");
			router.replace(BLOG_DRAFTS_HREF as Route);
			router.refresh();
		},
	});
	return (
		<ConfirmButton
			busy={remove.isPending}
			className="pointer-coarse:h-11 max-sm:h-11"
			confirmLabel="Delete"
			description="You can't get the text back."
			destructive
			disabled={disabled}
			onConfirm={() => remove.mutate()}
			size="default"
			title="Delete this draft?"
			variant="ghost"
		>
			Delete
		</ConfirmButton>
	);
}

/** Takes a post back from staff, so its writer can change it again. */
export function TakeBackButton({ id }: { id: string }) {
	const router = useRouter();
	const takeBack = useMutation({
		mutationFn: () => api.post<BlogDraft>(`${BLOG_DRAFTS_PATH}/${id}/withdraw`),
		onError: (error) => {
			errorToast(error);
			// Staff may have decided in the meantime: show what they did.
			router.refresh();
		},
		onSuccess: () => {
			toast.success("You have your post back");
			router.refresh();
		},
	});
	return (
		<Button
			busy={takeBack.isPending}
			className="pointer-coarse:h-11 max-sm:h-11"
			onClick={() => takeBack.mutate()}
			type="button"
			variant="secondary"
		>
			Take it back
		</Button>
	);
}
