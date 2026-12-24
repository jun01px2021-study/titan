"use client";

import type { ConnectedAppList } from "@hype/contracts/oauth-apps";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ConfirmButton } from "@/components/core/confirm-button";
import { SettingRow, SettingsCard } from "@/components/core/setting-controls";
import { errorMessage } from "@/components/core/use-settings";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";

type App = ConnectedAppList["apps"][number];

const KEY = ["oauth-apps", "connected"] as const;

/** Layout only: one connected app. Never shown. */
const SAMPLE: ConnectedAppList = {
	apps: [
		{
			clientId: "sample",
			connectedAt: "2026-01-02T12:00:00.000Z",
			name: "Example site",
			sharesProfile: true,
			website: "https://example.com",
		},
	],
};

function AppRow({ app }: { app: App }) {
	const queryClient = useQueryClient();
	const disconnect = useMutation({
		mutationFn: () => api.delete(`/api/oauth-apps/connected/${app.clientId}`),
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
		onSuccess: () => toast.success(`Stopped sharing with ${app.name}`),
	});
	const shared = app.sharesProfile
		? "your Steam ID, name and avatar"
		: "your Steam ID";
	return (
		<SettingRow
			description={
				<>
					Reads {shared} since {formatDate(app.connectedAt)}.{" "}
					<a
						className="break-all underline underline-offset-4"
						href={app.website}
						rel="noopener noreferrer nofollow"
						target="_blank"
					>
						{app.website}
					</a>
				</>
			}
			label={<span className="min-w-0 break-words">{app.name}</span>}
		>
			<ConfirmButton
				busy={disconnect.isPending}
				confirmLabel="Stop sharing"
				description="It can't read anything about you any more, and has to ask again before you can sign in to it with Titan. It keeps what it already received."
				destructive
				onConfirm={() => disconnect.mutate()}
				title={`Stop sharing with ${app.name}?`}
			>
				Stop sharing
			</ConfirmButton>
		</SettingRow>
	);
}

/** The sites this player signed in to with Titan (#539). */
export function ConnectedApps() {
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () => api.get<ConnectedAppList>("/api/oauth-apps/connected"),
		queryKey: KEY,
	});
	return (
		<SettingsCard
			description="Other sites and apps you signed in to with Titan. They never get your email and can't do anything in your name."
			title="Connected apps"
		>
			<QueryView
				data={data}
				empty={
					<p className="py-2 text-muted-foreground text-sm">
						You have not signed in to another site with Titan.
					</p>
				}
				error={error}
				errorTitle="Couldn't load your connected apps"
				isEmpty={(value) => value.apps.length === 0}
				label="Loading your connected apps"
				loading={isPending}
				onRetry={() => refetch()}
				sample={SAMPLE}
			>
				{(value) => (
					<div className="divide-y">
						{value.apps.map((app) => (
							<AppRow app={app} key={app.clientId} />
						))}
					</div>
				)}
			</QueryView>
		</SettingsCard>
	);
}
