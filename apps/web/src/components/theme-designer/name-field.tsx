"use client";

import { Input } from "@hype/ui/components/input";
import { useRef } from "react";

import { isSubmitEnter } from "@/lib/keys";

import { DESIGN_NAME_MAX } from "./design-model";

/** The name as a field: Enter or leaving it keeps, Escape does not. */
export function NameField({
	name,
	onDone,
}: {
	name: string;
	/** The new name, or null when it stays. */
	onDone: (name: string | null) => void;
}) {
	const done = useRef<boolean>(false);
	const finish = (next: string | null) => {
		if (!done.current) {
			done.current = true;
			onDone(next);
		}
	};
	return (
		<Input
			aria-label="Name of the design"
			className="h-10 min-w-0 flex-1"
			defaultValue={name}
			maxLength={DESIGN_NAME_MAX}
			onBlur={(event) => finish(event.target.value)}
			onKeyDown={(event) => {
				if (isSubmitEnter(event)) {
					finish(event.currentTarget.value);
				} else if (event.key === "Escape") {
					// Only the field closes, not the list around it.
					event.stopPropagation();
					finish(null);
				}
			}}
			ref={(input) => input?.focus()}
		/>
	);
}
