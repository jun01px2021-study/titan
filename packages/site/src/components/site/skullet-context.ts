// What the light skeleton parts (skullet.tsx) and the engine's chunk
// (skullet-engine.tsx) share: the contexts and the props. A module of its
// own, so neither of the two imports the other.
import type { ReactNode } from "react";
import { createContext } from "react";

/** The request's CSP nonce, for the inline script Skullet writes. */
export const SkulletNonce = createContext<string | undefined>(undefined);

/** True inside a skeleton drawn from sample data. */
export const SampleContext = createContext(false);

export interface SkeletonOfProps<T> {
	children: (value: T, isSample: boolean) => ReactNode;
	className?: string;
	data: T | null | undefined;
	/** Shown instead of the content when set. */
	error?: ReactNode;
	/** Read to screen readers while loading. */
	label: string;
	sample: T;
}

export interface EngineSkeletonOfProps<T> extends SkeletonOfProps<T> {
	/** What stood here before the engine took over: its first skeleton's layout. */
	last?: T;
}

export interface LoadingPartProps {
	children: ReactNode;
	className?: string;
	/** Skullet remembers the measured shape under this key. */
	id?: string;
	/** Read to screen readers while loading. */
	label: string;
	loading: boolean;
}
