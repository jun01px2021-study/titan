"use client";

import {
	DAILY_SALE_LIMITS,
	type DailySaleSettings,
	type DailySalesAdmin,
	dailySaleSettingsSchema,
} from "@hype/contracts/daily-sales";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { LabeledField } from "@/components/core/labeled-field";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { toastError } from "../use-api-error";
import { parseWhole } from "./staff-fields";

const DEALS_KEY = ["commerce", "admin", "daily-sales"] as const;
const { count, percent } = DAILY_SALE_LIMITS;

/** The number fields, as typed. */
const FIELDS = [
	{ label: "Items a day", name: "count", ...count, step: 1 },
	{ label: "Lowest discount (%)", name: "minPercent", ...percent },
	{ label: "Highest discount (%)", name: "maxPercent", ...percent },
] as const;
type DealsForm = Record<(typeof FIELDS)[number]["name"], string>;

/** The saved settings with the typed numbers, or null outside the limits. */
function typedSettings(
	saved: DailySaleSettings,
	form: DealsForm
): DailySaleSettings | null {
	const checked = dailySaleSettingsSchema.safeParse({
		...saved,
		count: parseWhole(form.count),
		maxPercent: parseWhole(form.maxPercent),
		minPercent: parseWhole(form.minPercent),
	});
	return checked.success ? checked.data : null;
}

/** The items on sale today, or why there are none. */
function TodaysPicks({ data }: { data: DailySalesAdmin }) {
	const today = data.history.find(
		(row) => row.day === data.today.day && !row.ended
	);
	if (!data.settings.enabled) {
		return (
			<p className="text-muted-foreground text-sm">
				Daily deals are off. No item has a daily discount.
			</p>
		);
	}
	if (!today?.picks.length) {
		return <p className="text-muted-foreground text-sm">No deals today yet.</p>;
	}
	return (
		<ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2 xl:grid-cols-3">
			{today.picks.map((pick) => (
				<li className="flex justify-between gap-2" key={pick.id}>
					<span className="min-w-0 truncate">{pick.name}</span>
					<span className="text-muted-foreground tabular-nums">
						{pick.percent}% off
					</span>
				</li>
			))}
		</ul>
	);
}

/** Today's deals in the shop: on or off, how many, how much, and roll again. */
export function DailyDealsCard() {
	const queryClient = useQueryClient();
	const switchId = useId();
	const { data, error, refetch } = useQuery({
		queryFn: () => api.get<DailySalesAdmin>("/api/commerce/admin/daily-sales"),
		queryKey: DEALS_KEY,
	});
	const [form, setForm] = useState<DealsForm>({
		count: "",
		maxPercent: "",
		minPercent: "",
	});
	const settings = data?.settings;
	useEffect(() => {
		if (settings) {
			setForm({
				count: String(settings.count),
				maxPercent: String(settings.maxPercent),
				minPercent: String(settings.minPercent),
			});
		}
	}, [settings]);
	const show = (next: DailySalesAdmin) =>
		queryClient.setQueryData(DEALS_KEY, next);
	const save = useMutation({
		mutationFn: (next: DailySaleSettings) =>
			api.put<DailySalesAdmin>(
				"/api/commerce/admin/daily-sales/settings",
				next
			),
		onError: (e) => toastError(e),
		onSuccess: (next) => {
			show(next);
			toast.success(
				next.settings.enabled ? "Daily deals saved" : "Daily deals are off"
			);
		},
	});
	const reroll = useMutation({
		mutationFn: () =>
			api.post<DailySalesAdmin>("/api/commerce/admin/daily-sales/reroll"),
		onError: (e) => toastError(e),
		onSuccess: (next) => {
			show(next);
			toast.success("New deals are on sale");
		},
	});
	const saveForm = (saved: DailySaleSettings) => {
		const next = typedSettings(saved, form);
		if (next) {
			save.mutate(next);
			return;
		}
		toast.error(
			`Enter ${count.min} to ${count.max} items a day, and discounts of ${percent.min}% to ${percent.max}% in steps of ${percent.step} with the lowest first.`
		);
	};
	const busy = save.isPending || reroll.isPending;
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Daily shop deals</CardTitle>
				<CardDescription>
					Random shop items on sale until 00:00 UTC. An item with a sale of its
					own is never picked. New numbers count from the next roll.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				{error && !data ? (
					<QueryError
						error={error}
						onRetry={() => refetch()}
						title="Couldn't load the daily deals"
					/>
				) : null}
				{data ? (
					<>
						<div className="flex items-center gap-2">
							<Switch
								checked={data.settings.enabled}
								disabled={busy}
								id={switchId}
								onCheckedChange={(enabled) =>
									save.mutate({ ...data.settings, enabled })
								}
							/>
							<Label htmlFor={switchId}>Daily deals</Label>
						</div>
						<div className="grid gap-3 sm:grid-cols-3">
							{FIELDS.map(({ label, max, min, name, step }) => (
								<LabeledField key={name} label={label}>
									{(id) => (
										<Input
											id={id}
											max={max}
											min={min}
											onChange={(e) =>
												setForm((f) => ({ ...f, [name]: e.target.value }))
											}
											step={step}
											type="number"
											value={form[name]}
										/>
									)}
								</LabeledField>
							))}
						</div>
						<TodaysPicks data={data} />
						<div className="flex flex-wrap justify-end gap-2">
							<Button
								disabled={busy || !data.settings.enabled}
								onClick={() => reroll.mutate()}
								size="sm"
								variant="outline"
							>
								Roll new deals now
							</Button>
							<Button
								disabled={busy}
								onClick={() => saveForm(data.settings)}
								size="sm"
							>
								Save
							</Button>
						</div>
					</>
				) : null}
			</CardContent>
		</Card>
	);
}
