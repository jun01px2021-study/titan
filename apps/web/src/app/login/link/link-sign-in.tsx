"use client";

import { Button, buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";

import { type EmailLinkResult, redeemEmailLink } from "@/lib/email-link";

const TOKEN_RE = /^[A-Za-z0-9]{48}$/;

type State =
	| { kind: "reading" }
	| { kind: "ready"; token: string }
	| { kind: "signing-in"; token: string }
	| { kind: "failed"; result: EmailLinkResult };

const NO_TOKEN: EmailLinkResult = { code: "INVALID_LINK", ok: false };

/**
 * Reads the token from the fragment, drops it from the address bar (and so
 * from history), and signs in only on a click: mail scanners that open the
 * link sign nobody in and do not use it up.
 */
export function LinkSignIn() {
	const [state, setState] = useState<State>({ kind: "reading" });

	useEffect(() => {
		const token = new URLSearchParams(window.location.hash.slice(1)).get("t");
		if (window.location.hash) {
			window.history.replaceState(
				window.history.state,
				"",
				window.location.pathname
			);
		}
		setState(
			token && TOKEN_RE.test(token)
				? { kind: "ready", token }
				: { kind: "failed", result: NO_TOKEN }
		);
	}, []);

	if (state.kind === "failed") {
		return <Failed result={state.result} />;
	}
	const busy = state.kind !== "ready";
	return (
		<>
			<div className="space-y-1">
				<h1 className="font-semibold text-lg tracking-tight">
					Sign in with your link
				</h1>
				<p className="text-muted-foreground text-sm">
					This signs this browser in to the Titan account the email was sent
					for. You can sign it out any time in Settings → Sessions.
				</p>
			</div>
			<Button
				className="w-full"
				disabled={busy}
				onClick={async () => {
					if (state.kind !== "ready") {
						return;
					}
					setState({ kind: "signing-in", token: state.token });
					const result = await redeemEmailLink(state.token);
					if (result.ok) {
						// A full load, so every part of the site sees the new session.
						window.location.replace("/");
						return;
					}
					setState({ kind: "failed", result });
				}}
				size="lg"
			>
				{state.kind === "signing-in" ? "Signing in…" : "Sign in"}
			</Button>
		</>
	);
}

function Failed({ result }: { result: EmailLinkResult }) {
	const banned = result.code === "BANNED_USER";
	const bannedHref = result.ban
		? `/banned?${new URLSearchParams({ ban: result.ban }).toString()}`
		: "/banned";
	let message =
		result.message ?? "This sign-in link expired or was already used.";
	if (result.code === "INVALID_LINK") {
		message =
			"This sign-in link expired or was already used. Ask for a new one.";
	}
	const alertText = banned ? "This account is banned." : message;
	return (
		<>
			<div className="space-y-1">
				<h1 className="font-semibold text-lg tracking-tight">
					{banned ? "Account banned" : "Link not valid"}
				</h1>
				<p className="text-muted-foreground text-sm" role="alert">
					{alertText}
				</p>
			</div>
			{banned ? (
				<Link
					className={buttonVariants({ className: "w-full", size: "lg" })}
					href={bannedHref as Route}
				>
					Details and appeal
				</Link>
			) : (
				<Link
					className={buttonVariants({ className: "w-full", size: "lg" })}
					href="/login"
				>
					Back to sign in
				</Link>
			)}
		</>
	);
}
