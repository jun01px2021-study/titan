"use client";

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { type FormEvent, useState } from "react";
import { PictureField } from "@/components/core/picture-field";
import { PASS_ADMIN_PAGES, type PassAdminTab } from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";
import { api } from "@/lib/api-client";

import {
	type AdminOverview,
	BASE,
	EnabledSwitch,
	useAdminMutation,
} from "./admin-shared";
import { formatDateRange } from "./format";
import { SeasonEndAdmin } from "./season-end-admin";
import { SeasonPlansAdmin } from "./season-plans-admin";
import { SeasonRewardsAdmin } from "./season-rewards-admin";
import { Section, SectionEmpty } from "./section";

const TABS = Object.keys(PASS_ADMIN_PAGES) as PassAdminTab[];

/** Start and end of a battle pass; nothing for one imported without dates. */
function CampaignDates({ end, start }: { end: string; start: string }) {
	const dates = formatDateRange(start, end);
	return dates ? (
		<p className="text-muted-foreground text-xs">{dates}</p>
	) : null;
}

function NewCampaignForm() {
	const [banner, setBanner] = useState("");
	const create = useAdminMutation(
		(body: Record<string, unknown>) => api.post(`${BASE}/campaigns`, body),
		"Battle pass created"
	);
	const onSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		// datetime-local is the viewer's zone: send ISO with a zone.
		const iso = (name: string) => {
			const date = new Date(String(form.get(name) ?? ""));
			return Number.isNaN(date.getTime()) ? "" : date.toISOString();
		};
		create.mutate({
			banner,
			enabled: true,
			endsAt: iso("endsAt"),
			name: String(form.get("name") ?? ""),
			slug: String(form.get("slug") ?? ""),
			startsAt: iso("startsAt"),
		});
	};
	return (
		<form className="grid gap-3 p-3 sm:grid-cols-2" onSubmit={onSubmit}>
			<div className="space-y-1">
				<Label htmlFor="bp-name">Name</Label>
				<Input id="bp-name" name="name" required />
			</div>
			<div className="space-y-1">
				<Label htmlFor="bp-slug">Slug</Label>
				<Input id="bp-slug" name="slug" pattern="[a-z0-9\-_]+" required />
			</div>
			<div className="space-y-1">
				<Label htmlFor="bp-start">Start</Label>
				<Input id="bp-start" name="startsAt" required type="date" />
			</div>
			<div className="space-y-1">
				<Label htmlFor="bp-end">End</Label>
				<Input id="bp-end" name="endsAt" required type="date" />
			</div>
			<div className="space-y-1 sm:col-span-2">
				<Label htmlFor="bp-banner">Banner</Label>
				<PictureField
					id="bp-banner"
					onChange={setBanner}
					placeholder="https://… or /path"
					type="text"
					value={banner}
				/>
			</div>
			<div className="sm:col-span-2">
				<Button busy={create.isPending} size="sm" type="submit">
					Create battle pass
				</Button>
			</div>
		</form>
	);
}

/** Battle passes, and the settings, ends and rewards of the seasons. */
export function ProgressionAdmin({ data }: { data: AdminOverview }) {
	const [tab, select] = usePageTab(PASS_ADMIN_PAGES, "campaigns", "Admin");
	const toggleCampaign = useAdminMutation(
		({ id, enabled }: { id: string; enabled: boolean }) =>
			api.patch(`${BASE}/campaigns/${id}`, { enabled }),
		"Battle pass updated"
	);

	return (
		<Tabs onValueChange={(value) => select(value as PassAdminTab)} value={tab}>
			<TabsList variant="line">
				{TABS.map((key) => (
					<TabsTrigger key={key} value={key}>
						{PASS_ADMIN_PAGES[key].label}
					</TabsTrigger>
				))}
			</TabsList>
			<TabsContent className="space-y-3 pt-4" value="campaigns">
				<Section title="New battle pass">
					<NewCampaignForm />
				</Section>
				<Section title="Battle passes">
					{data.campaigns.length === 0 ? (
						<SectionEmpty>No battle passes.</SectionEmpty>
					) : (
						<ul className="divide-y">
							{data.campaigns.map((c) => (
								<li
									className="flex items-center justify-between gap-3 px-3 py-2.5"
									key={c.id}
								>
									<div>
										<p className="font-medium text-sm">
											{c.name}{" "}
											<span className="font-mono text-muted-foreground text-xs">
												/{c.slug}
											</span>
										</p>
										<CampaignDates end={c.endsAt} start={c.startsAt} />
									</div>
									<EnabledSwitch
										enabled={c.enabled}
										onSwitch={(enabled) =>
											toggleCampaign.mutateAsync({ enabled, id: c.id })
										}
									/>
								</li>
							))}
						</ul>
					)}
				</Section>
			</TabsContent>
			<TabsContent className="space-y-3 pt-4" value="seasons">
				<SeasonPlansAdmin />
				<SeasonEndAdmin />
				<SeasonRewardsAdmin />
			</TabsContent>
		</Tabs>
	);
}
