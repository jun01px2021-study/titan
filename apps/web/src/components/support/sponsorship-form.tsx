"use client";

import {
	CREATOR_HANDLE_HINT,
	CREATOR_HANDLE_PATTERN,
} from "@hype/contracts/creator-limits";
import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
} from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useSubmit } from "@/components/support/use-submit";
import { useSessionDraft } from "@/hooks/use-session-draft";
import { api } from "@/lib/api-client";

import { ticketPath } from "./format";

const EMPTY = { description: "", handle: "", link: "" };

/** Kept in this tab until it is sent; then the request opens (#2065). */
export function YoutubeSponsorshipForm({ userId }: { userId: string }) {
	const router = useRouter();
	const [draft, setDraft, clearDraft] = useSessionDraft(
		`titan:sponsorship-draft:${userId}`,
		EMPTY
	);
	const { description, handle, link } = draft;
	const change = (next: Partial<typeof EMPTY>) =>
		setDraft((now) => ({ ...now, ...next }));
	const submit = useSubmit(
		() =>
			api.post<{ number: number }>("/api/support/sponsorships/youtube", {
				description,
				link,
				youtubeHandle: handle,
			}),
		{
			onSuccess: (r) => {
				clearDraft();
				router.push(ticketPath(r.number) as Route);
			},
			success: "Your sponsorship request has been submitted.",
		}
	);
	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				submit.mutate(undefined);
			}}
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="sp-link">Link</FieldLabel>
					<Input
						id="sp-link"
						maxLength={300}
						onChange={(e) => change({ link: e.target.value })}
						placeholder="https://www.youtube.com/watch?v=…"
						required
						type="url"
						value={link}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor="sp-handle">YouTube channel handle</FieldLabel>
					<Input
						autoComplete="off"
						id="sp-handle"
						maxLength={129}
						onChange={(e) => change({ handle: e.target.value })}
						pattern={CREATOR_HANDLE_PATTERN}
						placeholder="@YourChannel"
						required
						title={CREATOR_HANDLE_HINT}
						value={handle}
					/>
					<FieldDescription>
						The channel the video is on. An approved sponsorship gives your
						Steam account the YouTuber chat tag on our servers.
					</FieldDescription>
				</Field>
				<Field>
					<FieldLabel htmlFor="sp-description">Description</FieldLabel>
					<Textarea
						id="sp-description"
						maxLength={8000}
						onChange={(e) => change({ description: e.target.value })}
						placeholder="Give a brief description of what the video is about"
						required
						rows={6}
						value={description}
					/>
				</Field>
				<div className="rounded-xl bg-tint p-3 text-muted-foreground text-xs">
					<p className="mb-1 font-medium text-foreground">Submission</p>
					By requesting a sponsorship, you acknowledge that the information
					submitted is written to the best of your knowledge, and does not
					contain false or misleading information. If you are found to be
					abusing this feature, you will receive a severe penalty.
				</div>
				<div className="flex justify-end">
					<Button busy={submit.isPending} type="submit">
						{submit.isPending ? "Submitting…" : "Submit request"}
					</Button>
				</div>
			</FieldGroup>
		</form>
	);
}
