"use client";

import type { PushCategory } from "@hype/contracts/push";
import { Switch } from "@hype/ui/components/switch";
import type { ReactNode } from "react";

import {
	CATEGORY_ORDER,
	categoryOf,
} from "@/components/core/notification-categories";
import { SettingRow, SettingsCard } from "@/components/core/setting-controls";
import {
	type NotificationFlag,
	useNotificationPrefs,
	useSaveNotificationPrefs,
} from "@/lib/notification-prefs";

import { BrowserPushRow } from "./browser-push-row";

/** What each category holds; the names are the notifications page's. */
const CATEGORY_TEXT: Record<PushCategory, string> = {
	activity: "Comments, likes and mentions.",
	casino: "Results of coinflips, the jackpot and the lottery.",
	forum: "Replies to your threads and posts.",
	items: "Items and rewards that reach you.",
	market: "Sold items, filled buy orders and ended listings.",
	store: "Purchases, deliveries and Titan+.",
	support: "Replies to your support tickets.",
	system: "Account, invoice and security notices.",
	team: "Party, guild and faction invites.",
	trading: "Trade offers sent to you and their results.",
};

function Heading({ children }: { children: ReactNode }) {
	return (
		<h3 className="pt-4 pb-2 font-medium text-muted-foreground text-xs">
			{children}
		</h3>
	);
}

/**
 * Settings → General → Notifications (#1532): where notifications show up
 * (this browser, the launcher, the phone app) and which kinds. The bell keeps
 * every notification whatever is chosen here, except event reminders, Storm
 * reminders (#1973) and votes: off means none at all (push-event-reminders
 * and vote-notices jobs).
 * The phone app has the same category switches.
 */
export function NotificationsCard() {
	const { data } = useNotificationPrefs();
	const save = useSaveNotificationPrefs();
	if (!data) {
		return null;
	}
	const flag = (key: NotificationFlag, label: string) => (
		<Switch
			aria-label={label}
			checked={data[key]}
			onCheckedChange={(next) => save.mutate({ [key]: next })}
		/>
	);
	return (
		<SettingsCard
			description="Where Titan notifies you, and about what. The bell on the site keeps everything except the reminders and votes you turn off."
			id="notifications"
			title="Notifications"
		>
			<Heading>Where</Heading>
			<BrowserPushRow />
			<SettingRow
				description="Windows notifications, also while the launcher is minimized."
				id="setting-launcher-notifications"
				label="Launcher"
			>
				{flag("launcher", "Launcher")}
			</SettingRow>
			{data.launcher ? (
				<SettingRow
					description="The launcher shows nothing until you close the game."
					id="setting-launcher-quiet"
					label="Quiet while a game runs"
				>
					{flag("launcherQuietInGame", "Quiet while a game runs")}
				</SettingRow>
			) : null}
			<SettingRow
				description="On every phone you signed in to the app with."
				id="setting-phone-notifications"
				label="Phone app"
			>
				{flag("push", "Phone app")}
			</SettingRow>
			<Heading>About what</Heading>
			{CATEGORY_ORDER.map((key) => {
				const { label } = categoryOf(key);
				return (
					<SettingRow description={CATEGORY_TEXT[key]} key={key} label={label}>
						<Switch
							aria-label={label}
							checked={data.categories[key]}
							onCheckedChange={(next) =>
								save.mutate({ categories: { [key]: next } })
							}
						/>
					</SettingRow>
				);
			})}
			<SettingRow
				description="A notification 30 minutes before an event you answered Going or Maybe."
				id="setting-event-reminders"
				label="Event reminders"
			>
				{flag("eventReminders", "Event reminders")}
			</SettingRow>
			<SettingRow
				description="A notification 10 minutes before each Overcharge Storm."
				id="setting-storm-reminders"
				label="Storm reminders"
			>
				{flag("stormReminders", "Storm reminders")}
			</SettingRow>
			<SettingRow
				description="In the bell when a community vote opens, or when someone you follow posts a poll in the forum."
				id="setting-new-votes"
				label="New votes"
			>
				{flag("newVotes", "New votes")}
			</SettingRow>
			<SettingRow
				description="In the bell when a vote or poll you voted in closes."
				id="setting-vote-results"
				label="Vote results"
			>
				{flag("voteResults", "Vote results")}
			</SettingRow>
			<SettingRow
				description="Show what somebody wrote to you in notifications of the browser and the launcher. Off, they only say who wrote."
				id="setting-message-text"
				label="Show message text"
			>
				{flag("showPrivateText", "Show message text")}
			</SettingRow>
			{data.quietHours.enabled ? (
				<p className="py-3 text-muted-foreground text-xs">
					The quiet hours you set in the phone app count for every place.
				</p>
			) : null}
		</SettingsCard>
	);
}
