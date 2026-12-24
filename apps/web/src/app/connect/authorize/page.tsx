import type { OauthConsentInfo } from "@hype/contracts/oauth-apps";
import { buttonVariants } from "@hype/ui/components/button";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { Logo } from "@/components/site/logo";
import { apiGetOrNull } from "@/lib/api";
import { connectLoginPath } from "@/lib/connect-login";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

import { ConsentForm } from "./consent-form";

export const metadata: Metadata = {
	...NOINDEX,
	// The request is in the address: no other site gets to see it.
	referrer: "no-referrer",
	title: "Sign in with Titan",
};

type Search = Record<string, string | string[] | undefined>;

const one = (value: Search[string]) => (typeof value === "string" ? value : "");

const hostOf = (address: string): string => {
	try {
		return new URL(address).host;
	} catch {
		return "";
	}
};

function Shell({ children }: { children: ReactNode }) {
	return (
		<main className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-6 md:py-10">
			<Link
				aria-label="Titan home"
				className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
				href="/"
			>
				<Logo className="text-[4rem]" />
			</Link>
			<div className="w-full max-w-sm space-y-4 rounded-xl bg-tint p-6">
				{children}
			</div>
		</main>
	);
}

/**
 * The consent page of Login with Titan (#539). The OAuth provider sends a
 * signed-in player here with the signed request (CONSENT_PATH in
 * packages/auth). Nothing is shared by opening it: the form sends the signed
 * request back, and the provider refuses one that was changed.
 */
export default async function ConnectAuthorizePage({
	searchParams,
}: {
	searchParams: Promise<Search>;
}) {
	const search = await searchParams;
	const me = await getMe();
	if (!me) {
		const query = new URLSearchParams();
		for (const [name, value] of Object.entries(search)) {
			if (typeof value === "string") {
				query.append(name, value);
			}
		}
		redirect((connectLoginPath(query) ?? "/login") as Route);
	}
	const clientId = one(search.client_id);
	const info = clientId
		? await apiGetOrNull<OauthConsentInfo>(
				`/api/oauth-apps/${encodeURIComponent(clientId)}/consent`
			)
		: null;
	const redirectHost = hostOf(one(search.redirect_uri));
	if (!(info && redirectHost)) {
		return (
			<Shell>
				<h1 className="font-semibold text-lg tracking-tight">
					This sign-in request does not work
				</h1>
				<p className="text-muted-foreground text-sm">
					The app that sent you here is not registered with Titan any more, or
					your account can't use it. Nothing was shared.
				</p>
				<Link className={buttonVariants({ variant: "outline" })} href="/">
					Go to Titan
				</Link>
			</Shell>
		);
	}
	return (
		<Shell>
			<ConsentForm
				info={info}
				redirectHost={redirectHost}
				sharesProfile={one(search.scope).split(" ").includes("profile")}
				websiteHost={hostOf(info.app.website)}
			/>
		</Shell>
	);
}
