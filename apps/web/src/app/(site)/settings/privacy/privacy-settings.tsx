"use client";

import { Button, buttonVariants } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { OpenGiftsSetting } from "@/components/commerce/exchange/open-gifts-setting";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CopyButton } from "@/components/core/copy-button";
import {
	PlayerSettingRow,
	SaveNote,
} from "@/components/core/player-setting-rows";
import {
	SettingRow,
	SettingsCard,
	SettingsSkeleton,
} from "@/components/core/setting-controls";
import type { SettingsResponse } from "@/components/core/types";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import {
	errorMessage,
	SETTINGS_QUERY_KEY,
	useSaveSettings,
	useSettings,
} from "@/components/core/use-settings";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { patchOf, sentenceLabel, settingsIn } from "@/lib/player-settings";
import { SETTING_NOTES } from "@/lib/settings-index";
import { toast } from "@/lib/toast";
import { BadgesCard } from "./badge-settings";

import { BlockedPlayersList } from "./blocked-players";

const TRADE_URL_RE =
	/^https:\/\/steamcommunity\.com\/tradeoffer\/new\/\?partner=\d{1,12}&token=[a-zA-Z0-9_-]{1,16}$/;

const PRIVACY_SETTINGS = settingsIn("privacy");
const PRIVACY_KEYS = PRIVACY_SETTINGS.map(({ key }) => key);

export function PrivacySettings() {
	return (
		<>
			<TradingSettings />
			<SettingsCard
				description="They can't follow you, reply to you, mention you or send you gifts or trade offers, and you don't see their posts, comments or chat messages."
				id="blocked-players"
				title="Blocked players"
			>
				<BlockedPlayersList />
			</SettingsCard>
		</>
	);
}

function TradingSettings() {
	const { data, error, isPending, refetch } = useSettings();
	if (isPending) {
		return <SettingsSkeleton rows={2} />;
	}
	if (!data) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title="Couldn't load your settings"
			/>
		);
	}
	return (
		<>
			<TradingCard data={data} />
			<WebsiteCard />
			<BadgesCard steamId={data.identity.steamId} />
		</>
	);
}

function TradingCard({ data }: { data: SettingsResponse }) {
	const queryClient = useQueryClient();
	const [tradeUrl, setTradeUrl] = useState(data.privacy.tradeUrl);
	const [reveal, setReveal] = useState(false);
	const save = useSaveSettings("privacy");
	const regenerate = useMutation({
		mutationFn: () =>
			api.post<{ tradeSecret: string }>("/api/core/settings/trade-secret"),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: async () => {
			toast.success("New trade URL generated — the old one no longer works");
			await queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
		},
	});
	const valid = tradeUrl === "" || TRADE_URL_RE.test(tradeUrl.trim());
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	const titanTradeUrl = `${origin}/trading?partner=${data.identity.steamId}&secret=${data.privacy.tradeSecret}`;
	const token = data.privacy.tradeUrl.split("token=")[1] ?? "";
	return (
		<SettingsCard
			description="Used for trade offers on the site and the gems exchange."
			id="trading"
			title="Trading"
		>
			<form
				className="space-y-2 py-3"
				onSubmit={(e) => {
					e.preventDefault();
					if (valid) {
						save.mutate({ tradeUrl: tradeUrl.trim() });
					}
				}}
			>
				<div className="flex items-center justify-between gap-2">
					<label className="font-medium text-sm" htmlFor="steam-trade-url">
						Steam trade URL
					</label>
					<a
						className="inline-flex items-center gap-1 text-muted-foreground text-xs hover:underline"
						href="https://steamcommunity.com/my/tradeoffers/privacy#trade_offer_access_url"
						rel="noopener noreferrer"
						target="_blank"
					>
						Find my trade URL <ExternalLinkIcon className="size-3" />
					</a>
				</div>
				<div className="flex gap-2">
					<Input
						aria-invalid={!valid}
						id="steam-trade-url"
						onChange={(e) => setTradeUrl(e.target.value)}
						placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…&token=…"
						value={tradeUrl}
					/>
					<Button
						disabled={
							!valid || tradeUrl === data.privacy.tradeUrl || save.isPending
						}
						type="submit"
					>
						Save
					</Button>
				</div>
				<p className="text-muted-foreground text-xs">
					{valid ? (
						<>
							Required to use the gems exchange.{" "}
							{token ? (
								<button
									className="font-mono underline"
									onClick={() => setReveal(!reveal)}
									type="button"
								>
									token: {reveal ? token : "••••••••"}
								</button>
							) : null}
						</>
					) : (
						<span className="text-destructive">
							Invalid Steam trade offer URL.
						</span>
					)}
				</p>
			</form>
			<SettingRow
				description="Anyone with this link can send you Titan trade offers. Regenerating invalidates the previous link."
				id="setting-titan-trade-url"
				label="Titan trade URL"
			>
				<span className="max-w-56 truncate font-mono text-muted-foreground text-xs">
					{titanTradeUrl}
				</span>
				<CopyButton label="Copy trade URL" value={titanTradeUrl} />
				<ConfirmButton
					confirmLabel="Regenerate"
					description="Your current Titan trade URL will stop working immediately. This cannot be undone."
					destructive
					disabled={regenerate.isPending}
					onConfirm={() => regenerate.mutate()}
					title="Regenerate trade URL?"
				>
					<RefreshCwIcon />
					Regenerate
				</ConfirmButton>
			</SettingRow>
			<OpenGiftsSetting />
		</SettingsCard>
	);
}

function WebsiteCard() {
	const { data, error, isPending, refetch } = usePlayerSettings({
		onFocus: true,
	});
	const save = useSavePlayerSettings();
	if (isPending) {
		return <SettingsSkeleton rows={1} />;
	}
	if (!data) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title="Couldn't load your privacy settings"
			/>
		);
	}
	return (
		<SettingsCard
			action={<SaveNote keys={PRIVACY_KEYS} />}
			id="website"
			title="Website"
		>
			{PRIVACY_SETTINGS.map((setting) => (
				<PlayerSettingRow
					description={SETTING_NOTES[setting.key]}
					key={setting.key}
					label={sentenceLabel(setting.label)}
					locked={data.lockedSettings.includes(setting.key)}
					lockedOptions={data.lockedOptions[setting.key]}
					onChange={(value, onSaved) =>
						save.mutate(patchOf(setting.key, value), { onSuccess: onSaved })
					}
					setting={setting}
					value={data.values[setting.key]}
				/>
			))}
			<SettingRow
				description="Devices that are signed in to your account."
				label="Sessions"
			>
				<Link
					className={buttonVariants({ size: "sm", variant: "outline" })}
					href="/settings/sessions"
				>
					Manage
				</Link>
			</SettingRow>
		</SettingsCard>
	);
}
