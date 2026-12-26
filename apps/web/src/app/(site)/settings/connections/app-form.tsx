"use client";

import type { OauthApp, OauthAppCreate } from "@hype/contracts/oauth-apps";
import {
	appWebsiteProblem,
	OAUTH_APP_NAME_MAX,
	OAUTH_APP_NAME_MIN,
	OAUTH_APP_REDIRECTS_MAX,
	OAUTH_APP_URL_MAX,
	redirectUriProblem,
} from "@hype/contracts/oauth-apps-limits";
import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { type FormEvent, useId, useState } from "react";

import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";

const linesOf = (text: string): string[] =>
	text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

function redirectsProblem(t: Translate, list: string[]): string | null {
	if (list.length === 0) {
		return t("Add at least one address.");
	}
	if (list.length > OAUTH_APP_REDIRECTS_MAX) {
		return t("At most {count} addresses.", { count: OAUTH_APP_REDIRECTS_MAX });
	}
	if (new Set(list).size !== list.length) {
		return t("Each address only once.");
	}
	if (list.some((uri) => uri.length > OAUTH_APP_URL_MAX)) {
		return t("At most {count} characters for each address.", {
			count: OAUTH_APP_URL_MAX,
		});
	}
	for (const uri of list) {
		const problem = redirectUriProblem(uri);
		if (problem) {
			return `${uri}: ${problem}`;
		}
	}
	return null;
}

/** Registers an app, or changes one (`app`). The server checks it all again. */
export function AppForm({
	app,
	busy,
	error,
	onCancel,
	onSubmit,
}: {
	app?: OauthApp;
	busy: boolean;
	/** The server's refusal. */
	error?: string;
	onCancel: () => void;
	onSubmit: (input: OauthAppCreate) => void;
}) {
	const t = useT();
	const id = useId();
	const [name, setName] = useState(app?.name ?? "");
	const [website, setWebsite] = useState(app?.website ?? "");
	const [redirects, setRedirects] = useState(
		app?.redirectUris.join("\n") ?? ""
	);
	const [tried, setTried] = useState(false);

	const input: OauthAppCreate = {
		name: name.trim(),
		redirectUris: linesOf(redirects),
		website: website.trim(),
	};
	const problems = {
		name:
			input.name.length < OAUTH_APP_NAME_MIN
				? t("At least {count} characters.", { count: OAUTH_APP_NAME_MIN })
				: null,
		redirects: redirectsProblem(t, input.redirectUris),
		website: appWebsiteProblem(input.website),
	};
	const submit = (event: FormEvent) => {
		event.preventDefault();
		setTried(true);
		if (!(busy || problems.name || problems.redirects || problems.website)) {
			onSubmit(input);
		}
	};
	const shown = (problem: string | null) => (tried ? problem : null);
	return (
		<form className="space-y-4 py-3" noValidate onSubmit={submit}>
			<Field>
				<FieldLabel htmlFor={`${id}-name`}>{t("App name")}</FieldLabel>
				<Input
					aria-invalid={Boolean(shown(problems.name))}
					autoComplete="off"
					id={`${id}-name`}
					maxLength={OAUTH_APP_NAME_MAX}
					onChange={(event) => setName(event.target.value)}
					value={name}
				/>
				<FieldDescription>
					{t("Players see it before they agree.")}
				</FieldDescription>
				<FieldError>{shown(problems.name)}</FieldError>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-website`}>{t("Website")}</FieldLabel>
				<Input
					aria-invalid={Boolean(shown(problems.website))}
					autoComplete="off"
					id={`${id}-website`}
					inputMode="url"
					maxLength={OAUTH_APP_URL_MAX}
					onChange={(event) => setWebsite(event.target.value)}
					placeholder="https://example.com"
					value={website}
				/>
				<FieldError>{shown(problems.website)}</FieldError>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-redirects`}>
					{t("Redirect addresses")}
				</FieldLabel>
				<Textarea
					aria-invalid={Boolean(shown(problems.redirects))}
					autoCapitalize="off"
					className="break-all font-mono text-xs"
					id={`${id}-redirects`}
					onChange={(event) => setRedirects(event.target.value)}
					placeholder="https://example.com/auth/titan/callback"
					rows={3}
					spellCheck={false}
					value={redirects}
				/>
				<FieldDescription>
					{t(
						"Where players return after they sign in. One full address per line, at most {count}. A sign-in must use one of them exactly.",
						{ count: OAUTH_APP_REDIRECTS_MAX }
					)}
				</FieldDescription>
				<FieldError>{shown(problems.redirects)}</FieldError>
			</Field>
			{error ? <FieldError>{error}</FieldError> : null}
			<div className="flex gap-2">
				<Button busy={busy} size="sm" type="submit">
					{app ? t("Save") : t("Register app")}
				</Button>
				<Button
					disabled={busy}
					onClick={onCancel}
					size="sm"
					type="button"
					variant="outline"
				>
					{t("Cancel")}
				</Button>
			</div>
		</form>
	);
}
