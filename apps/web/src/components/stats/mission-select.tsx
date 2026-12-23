"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";

import { SimpleSelect } from "@/components/admin/simple-select";

/** A list of pages to pick from, kept in the address like the chips are. */
export function LinkSelect({
	label,
	options,
	value,
}: {
	label: string;
	/** Each choice and its address. */
	options: { label: string; value: string }[];
	value: string;
}) {
	const router = useRouter();
	return (
		<SimpleSelect
			aria-label={label}
			className="w-full sm:w-72"
			onChange={(href) => {
				if (href !== value) {
					router.push(href as Route, { scroll: false });
				}
			}}
			options={options}
			value={value}
		/>
	);
}
