"use client";

// Skullet's engine (the `skullet/react` components), loaded by the first
// skeleton a page draws (skullet.tsx). Each outermost skeleton has its own
// SkulletProvider for the nonce; skeletons inside it share that one. The
// theme is not set here: the server writes it once (SkulletShell in
// apps/web, components/site/skullet-shell.tsx).

import type { ReactNode } from "react";
import { createContext, useContext } from "react";
import { Skeleton, SkeletonBox, SkulletProvider } from "skullet/react";

import type {
	EngineSkeletonOfProps,
	LoadingPartProps,
} from "./skullet-context";
import { SampleContext, SkulletNonce } from "./skullet-context";

const Provided = createContext(false);

/** The provider once per tree of skeletons. */
function Engine({ children }: { children: ReactNode }) {
	const nonce = useContext(SkulletNonce);
	if (useContext(Provided)) {
		return children;
	}
	return (
		<SkulletProvider nonce={nonce}>
			<Provided.Provider value>{children}</Provided.Provider>
		</SkulletProvider>
	);
}

export function EngineSkeletonOf<T>({
	children,
	className,
	data,
	error,
	label,
	last,
	sample,
}: EngineSkeletonOfProps<T>) {
	const empty = data === null || data === undefined;
	/** Layout only, never real: the last data may come back as the real one. */
	const isLayout = (value: T) => value === sample || (empty && value === last);
	return (
		<Engine>
			<Skeleton
				className={className}
				data={data}
				error={error}
				label={label}
				sample={last ?? sample}
			>
				{(value) => (
					<SampleContext.Provider value={isLayout(value)}>
						{children(value, isLayout(value))}
					</SampleContext.Provider>
				)}
			</Skeleton>
		</Engine>
	);
}

/** A shimmer box needs no provider: its style tag takes no nonce (style-src allows inline). */
export const EngineLoadingBox = SkeletonBox;

export function EngineLoadingPart({
	children,
	className,
	id,
	label,
	loading,
}: LoadingPartProps) {
	return (
		<Engine>
			<Skeleton className={className} id={id} label={label} loading={loading}>
				{children}
			</Skeleton>
		</Engine>
	);
}
