"use client";

import type { AppSetup } from "@hype/contracts/two-step";
import { Button } from "@hype/ui/components/button";
import { type ReactNode, useState } from "react";

import { CopyButton } from "@/components/core/copy-button";

import { AppCodeForm } from "./code-forms";
import { QrCode } from "./qr-code";

const SPACES = / /g;

function Step({
	n,
	title,
	children,
}: {
	n: number;
	title: string;
	children: ReactNode;
}) {
	return (
		<li className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
			<span
				aria-hidden="true"
				className="flex size-8 items-center justify-center rounded-full bg-brand font-display font-extrabold text-brand-foreground tabular-nums"
			>
				{n}
			</span>
			<h3 className="font-semibold text-sm">{title}</h3>
			{/* Phone: the content uses the full width under the number. */}
			<div className="col-span-2 space-y-2 sm:col-span-1 sm:col-start-2">
				{children}
			</div>
		</li>
	);
}

/** The setup key, which comes in groups of four, large enough to copy by eye. */
function SetupKey({ value }: { value: string }) {
	return (
		<div className="flex items-start gap-2 rounded-lg bg-tint p-3">
			<p
				className="flex min-w-0 flex-1 select-all flex-wrap gap-x-2.5 gap-y-1 font-bold font-display text-lg tabular-nums leading-tight tracking-wide"
				translate="no"
			>
				{value.split(" ").map((group, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed groups of one key
					<span key={i}>{group}</span>
				))}
			</p>
			<CopyButton label="Copy setup key" value={value.replace(SPACES, "")} />
		</div>
	);
}

/**
 * Connecting an authenticator app: install one, scan the QR code (or type
 * the setup key, or open the app on this phone), then prove it with a first
 * code. Nothing changes until that code is accepted.
 */
export function SetupCard({
	setup,
	accountName,
	onVerify,
	onCancel,
}: {
	setup: AppSetup;
	/** The name the app will show next to "titan.tf". */
	accountName: string;
	/** Resolves to null when the first code was right, else to the refusal. */
	onVerify: (code: string) => Promise<string | null>;
	onCancel: () => void;
}) {
	const [code, setCode] = useState("");
	const [pending, setPending] = useState(false);
	const [failure, setFailure] = useState<string | null>(null);
	const verify = (value: string) => {
		setPending(true);
		onVerify(value)
			.then((refused) => {
				setFailure(refused);
				if (refused) {
					setCode("");
				}
			})
			.finally(() => setPending(false));
	};
	return (
		<section
			aria-labelledby="two-step-setup-title"
			className="space-y-5 rounded-xl bg-card p-4 sm:p-5"
		>
			<div className="flex items-start justify-between gap-3">
				<h2
					className="font-display font-extrabold text-2xl uppercase leading-none"
					id="two-step-setup-title"
				>
					Connect your authenticator app
				</h2>
				<Button onClick={onCancel} size="sm" variant="ghost">
					Cancel
				</Button>
			</div>
			<ol className="space-y-6">
				<Step n={1} title="Install an authenticator app on your phone">
					<p className="max-w-prose text-muted-foreground text-sm">
						An authenticator app shows a new 6-digit code every 30 seconds, also
						without internet. Google Authenticator, Microsoft Authenticator,
						2FAS and Aegis are free and all work. Already have one? Use it.
					</p>
				</Step>
				<Step n={2} title="Add titan.tf to the app">
					<div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
						<div className="order-2 space-y-1.5 sm:order-1">
							<QrCode
								className="w-44"
								label="QR code that adds titan.tf to your authenticator app"
								matrix={setup.qr}
							/>
							<p className="text-muted-foreground text-xs sm:hidden">
								For an app on another device.
							</p>
						</div>
						<div className="order-1 space-y-3 sm:order-2">
							<p className="hidden text-muted-foreground text-sm sm:block">
								In the app, choose to add an account and scan this QR code. The
								app will list it as titan.tf ({accountName}).
							</p>
							<Button
								className="w-full sm:hidden"
								nativeButton={false}
								render={<a href={setup.uri} />}
								variant="outline"
							>
								Open my authenticator app
							</Button>
							<div className="space-y-1.5">
								<p className="font-medium text-sm">
									Cannot scan? Type this setup key into the app
								</p>
								<SetupKey value={setup.key} />
								<p className="text-muted-foreground text-xs">
									Keep the key to yourself. Whoever has it gets your codes.
								</p>
							</div>
						</div>
					</div>
				</Step>
				<Step n={3} title="Type the code the app shows now">
					<AppCodeForm
						align="start"
						autoFocus={false}
						error={failure}
						hideLabel
						hint="This proves the app is connected. Nothing is on before it."
						id="two-step-first-code"
						label="6-digit code for titan.tf"
						onChange={setCode}
						onSubmit={verify}
						pending={pending}
						value={code}
					/>
				</Step>
			</ol>
		</section>
	);
}
