"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { CREATOR_CODE_MAX_LENGTH } from "@hype/contracts/creator-code-limits";
import type { MyCreatorCode } from "@hype/contracts/creator-codes";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartHandshakeIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/core/copy-button";
import { Credits, Num } from "@/components/core/num";
import { QueryView } from "@/components/site/query-state";
import { PlayerLink } from "@/components/social/profile-hover";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { toastError } from "./use-api-error";

const PATH = "/api/commerce/creator-code";
const KEY = ["commerce", "creator-code"] as const;
const CODE_ID = "creator-code";

type Supported = NonNullable<MyCreatorCode["supported"]>;
type Mine = NonNullable<MyCreatorCode["mine"]>;

/** Layout only, never shown. */
const SAMPLE: MyCreatorCode = { mine: null, supported: null };

const useCreatorCode = () =>
	useQuery({
		queryFn: () => api.get<MyCreatorCode>(PATH),
		queryKey: KEY,
	});

const creatorName = ({ code, creator }: Supported) =>
	plainPlayerName(creator.name) || code;

function CreatorLink({ supported }: { supported: Supported }) {
	return (
		<PlayerLink
			className="font-medium underline-offset-4 hover:underline"
			steamId={supported.creator.steamId}
		>
			{creatorName(supported)}
		</PlayerLink>
	);
}

/** Whose code my purchases count for: enter one, or remove it. */
function SupportForm({ supported }: { supported: Supported | null }) {
	const queryClient = useQueryClient();
	const form = useFormErrors();
	const [code, setCode] = useState("");
	const save = useMutation({
		mutationFn: (next: string | null) =>
			api.put<MyCreatorCode>(PATH, { code: next }),
		onError: (e) => toastError(e),
		onSuccess: (res) => {
			queryClient.setQueryData(KEY, res);
			setCode("");
			toast.success(
				res.supported
					? `Your purchases now support ${creatorName(res.supported)}`
					: "Creator code removed"
			);
		},
	});

	return (
		<>
			{supported ? (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-3">
					<div className="min-w-0 text-sm">
						<p>
							You support <CreatorLink supported={supported} />
						</p>
						<p className="text-muted-foreground text-xs">
							{supported.active
								? `Code ${supported.code}`
								: `Code ${supported.code} is switched off. Your purchases do not count for it now.`}
						</p>
					</div>
					<Button
						disabled={save.isPending}
						onClick={() => save.mutate(null)}
						size="sm"
						variant="outline"
					>
						Remove
					</Button>
				</div>
			) : null}
			<form
				className="space-y-2"
				noValidate
				onSubmit={form.onSubmit(
					() => save.mutate(code.trim()),
					() => ({ [CODE_ID]: code.trim() ? null : "Enter a code first." })
				)}
			>
				<Label htmlFor={CODE_ID}>
					{supported ? "Another creator's code" : "Creator's code"}
				</Label>
				<div className="flex flex-wrap gap-2">
					<Input
						autoCapitalize="off"
						autoComplete="off"
						className="h-11 min-w-0 flex-1 basis-48 text-base tracking-wide"
						id={CODE_ID}
						maxLength={CREATOR_CODE_MAX_LENGTH}
						onChange={(e) => {
							setCode(e.target.value);
							form.clear(CODE_ID);
						}}
						spellCheck={false}
						value={code}
						{...form.invalid(CODE_ID)}
					/>
					<Button
						busy={save.isPending}
						className="h-11"
						type="submit"
						variant="secondary"
					>
						<HeartHandshakeIcon />
						Support creator
					</Button>
				</div>
				{form.error(CODE_ID)}
			</form>
		</>
	);
}

/** For a creator: my own code and what it earned. */
function MyCode({ mine }: { mine: Mine }) {
	const facts = [
		{ label: "Sales", value: <Num value={mine.sales} /> },
		{ label: "Next payout", value: <Credits cents={mine.waitingCents} /> },
		{ label: "This month", value: <Credits cents={mine.monthCents} /> },
		{ label: "In all", value: <Credits cents={mine.earnedCents} /> },
	];
	return (
		<div className="space-y-3 rounded-lg bg-tint p-3">
			<div className="flex items-center gap-1">
				<p className="text-sm">
					Your code: <span className="font-medium">{mine.code}</span>
				</p>
				<CopyButton
					label={`Copy code ${mine.code}`}
					size="icon-xs"
					value={mine.code}
				/>
			</div>
			<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				{facts.map((fact) => (
					<div key={fact.label}>
						<dt className="text-muted-foreground text-xs">{fact.label}</dt>
						<dd className="font-medium tabular-nums">{fact.value}</dd>
					</div>
				))}
			</dl>
			<p className="text-muted-foreground text-xs">
				{mine.active ? (
					<>
						You get {mine.percent}% of each sale, paid once a day, up to{" "}
						<Credits cents={mine.monthMaxCents} /> a month. Sales above that
						limit pay nothing.
					</>
				) : (
					"Your code is switched off. New purchases do not count and nothing is paid until staff switch it on again."
				)}
			</p>
		</div>
	);
}

/** Promotions page: support a creator with my purchases (#538). */
export function CreatorCodeCard() {
	const { data, error, isPending, refetch } = useCreatorCode();
	return (
		<section
			aria-labelledby="creator-code-heading"
			className="mb-8 space-y-4 rounded-xl bg-card p-4 sm:p-5"
		>
			<div className="space-y-1">
				<h2
					className="font-display font-extrabold text-xl uppercase"
					id="creator-code-heading"
				>
					Support a creator
				</h2>
				<p className="text-muted-foreground text-sm">
					Enter a creator's code once. You pay the same prices, and the creator
					gets a part of what you spend in the shop.
				</p>
			</div>
			<QueryView
				data={data}
				error={error}
				errorTitle="Couldn't load your creator code"
				label="Loading your creator code"
				loading={isPending}
				onRetry={() => refetch()}
				sample={SAMPLE}
			>
				{({ mine, supported }) => (
					<div className="space-y-4">
						<SupportForm supported={supported} />
						{mine ? <MyCode mine={mine} /> : null}
					</div>
				)}
			</QueryView>
		</section>
	);
}

/** Checkout: who this purchase supports. Nothing when nobody is named. */
export function SupportingCreator() {
	const { data } = useCreatorCode();
	const supported = data?.supported;
	if (!supported?.active) {
		return null;
	}
	return (
		<div className="flex justify-between gap-3 text-sm">
			<Link
				className="text-muted-foreground underline-offset-4 hover:underline"
				href="/promotions"
			>
				Supporting
			</Link>
			<span className="min-w-0 truncate">
				<CreatorLink supported={supported} />
			</span>
		</div>
	);
}
