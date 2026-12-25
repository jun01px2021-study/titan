"use client";

import {
	MAX_REWARD_LIMIT,
	type RewardLimits,
} from "@hype/contracts/challenge-reward-limit";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import type { FactoryOptions } from "../types";
import { errorMessage } from "../utils";
import { Field, OPTIONS_KEY } from "./shared";

const FIELDS = [
	{ key: "perDay", label: "Rewards per day" },
	{ key: "perWeek", label: "Rewards per week" },
] as const;

const shown = (limit: number | null) => (limit === null ? "" : String(limit));
const limitOf = (text: string) => (text.trim() === "" ? null : Number(text));

/** The limits as text, for the moderators who can't change them. */
function LimitList({ limits }: { limits: RewardLimits }) {
	return (
		<dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
			{FIELDS.map(({ key, label }) => (
				<div key={key}>
					<dt className="text-muted-foreground text-xs">{label}</dt>
					<dd className="font-medium">{limits[key] ?? "No limit"}</dd>
				</div>
			))}
		</dl>
	);
}

/** Rewards per player, per day and per week (#219). Empty: no limit. */
export function RewardLimitForm({
	limits,
}: {
	limits: NonNullable<FactoryOptions["rewardLimits"]>;
}) {
	const queryClient = useQueryClient();
	/** What was typed; a field not in it shows the saved limit. */
	const [draft, setDraft] = useState<
		Partial<Record<keyof RewardLimits, string>>
	>({});
	const [reason, setReason] = useState("");
	const save = useMutation({
		mutationFn: (body: RewardLimits & { reason: string }) =>
			api.put<RewardLimits>("/api/challenges/factory/reward-limits", body),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: ({ perDay, perWeek }) => {
			toast.success("Reward limit saved");
			queryClient.setQueryData<FactoryOptions>(
				OPTIONS_KEY,
				(all) =>
					all && {
						...all,
						rewardLimits: { canEdit: limits.canEdit, perDay, perWeek },
					}
			);
			setDraft({});
			setReason("");
			queryClient.invalidateQueries({ queryKey: OPTIONS_KEY });
		},
	});
	if (!limits.canEdit) {
		return <LimitList limits={limits} />;
	}
	const textOf = (key: keyof RewardLimits) => draft[key] ?? shown(limits[key]);
	const next: RewardLimits = {
		perDay: limitOf(textOf("perDay")),
		perWeek: limitOf(textOf("perWeek")),
	};
	const changed = FIELDS.some(({ key }) => next[key] !== limits[key]);
	const submit = (event: FormEvent) => {
		event.preventDefault();
		save.mutate({ ...next, reason });
	};
	return (
		<form className="flex flex-wrap items-start gap-3" onSubmit={submit}>
			{FIELDS.map(({ key, label }) => (
				<Field
					hint="Empty: no limit"
					htmlFor={`reward-limit-${key}`}
					key={key}
					label={label}
				>
					<Input
						className="w-36"
						id={`reward-limit-${key}`}
						inputMode="numeric"
						max={MAX_REWARD_LIMIT}
						min={1}
						onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
						placeholder="No limit"
						step={1}
						type="number"
						value={textOf(key)}
					/>
				</Field>
			))}
			<Field
				hint="For the staff log"
				htmlFor="reward-limit-reason"
				label="Reason"
			>
				<Input
					className="w-64 max-w-full"
					id="reward-limit-reason"
					maxLength={500}
					minLength={3}
					onChange={(e) => setReason(e.target.value)}
					required
					value={reason}
				/>
			</Field>
			<Button
				busy={save.isPending}
				className="sm:mt-6"
				disabled={!changed}
				type="submit"
			>
				Save
			</Button>
		</form>
	);
}
