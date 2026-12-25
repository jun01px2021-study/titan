"use client";

// Every dropdown that picks an Unusual effect (#2008): the shared long list,
// with the still of each effect left of its name. The caller has the effects.

import { useMemo } from "react";

import { unusualStill } from "@/components/flair/unusual-art";
import { LookSelect, type LookSelectProps } from "./look-select";

export function EffectPicker({
	label = "Unusual effect",
	options,
	...props
}: Omit<LookSelectProps, "label" | "search"> & {
	/** The drawer's title, where "Unusual effect" says too little. */
	label?: string;
}) {
	const drawn = useMemo(
		() =>
			options.map((option) => ({
				...option,
				mark: { picture: unusualStill(option.id) },
			})),
		[options]
	);
	return (
		<LookSelect
			{...props}
			label={label}
			options={drawn}
			search="Search effects"
		/>
	);
}
