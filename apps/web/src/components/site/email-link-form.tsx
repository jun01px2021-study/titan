"use client";

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useState } from "react";

import { requestEmailLink } from "@/lib/email-link";

type State =
	| { kind: "closed" }
	| { kind: "open"; error?: string }
	| { kind: "sending" }
	| { kind: "sent"; email: string };

/**
 * /login: "Email me a sign-in link" (#208). Works for an account that
 * confirmed its email in Settings; the answer never says whether one did.
 * The link goes back to `callbackURL`, also in another browser.
 */
export function EmailLinkForm({ callbackURL }: { callbackURL?: string }) {
	const [state, setState] = useState<State>({ kind: "closed" });
	const [email, setEmail] = useState("");

	if (state.kind === "closed") {
		return (
			<Button
				className="w-full"
				onClick={() => setState({ kind: "open" })}
				variant="ghost"
			>
				Email me a sign-in link instead
			</Button>
		);
	}
	if (state.kind === "sent") {
		return (
			<p className="rounded-md border px-3 py-2 text-sm" role="status">
				If {state.email} is the confirmed email of a Titan account, a sign-in
				link is on its way. It works once, for 15 minutes.{" "}
				<button
					className="underline"
					onClick={() => setState({ kind: "open" })}
					type="button"
				>
					Use another address
				</button>
			</p>
		);
	}
	const sending = state.kind === "sending";
	const error = state.kind === "open" ? state.error : undefined;
	return (
		<form
			className="space-y-2"
			onSubmit={async (e) => {
				e.preventDefault();
				const address = email.trim();
				setState({ kind: "sending" });
				const result = await requestEmailLink(address, callbackURL);
				setState(
					result.ok
						? { email: address, kind: "sent" }
						: {
								error: result.message ?? "Could not send the link. Try again.",
								kind: "open",
							}
				);
			}}
		>
			<label className="font-medium text-sm" htmlFor="login-email">
				Your confirmed email
			</label>
			<div className="flex gap-2">
				<Input
					aria-invalid={error ? true : undefined}
					autoComplete="email"
					id="login-email"
					inputMode="email"
					maxLength={254}
					onChange={(e) => setEmail(e.target.value)}
					required
					type="email"
					value={email}
				/>
				<Button disabled={sending || !email.trim()} type="submit">
					{sending ? "Sending…" : "Send link"}
				</Button>
			</div>
			{error ? (
				<p className="text-destructive text-sm" role="alert">
					{error}
				</p>
			) : null}
			<p className="text-muted-foreground text-xs">
				For accounts that confirmed an email in Settings. Staff sign in with
				Steam.
			</p>
		</form>
	);
}
