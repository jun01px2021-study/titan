// Who can see a saved loadout: only its maker, anyone holding the link, or
// everyone (it is listed in Browse). Save and each card of My loadouts offer
// the same three.

import {
	VISIBILITIES,
	type Visibility,
} from "@hype/contracts/tf2-creations/common";
import { OptionSelect } from "@hype/ui/components/option-select";

const NAMES: Readonly<Record<Visibility, string>> = {
	private: "Only me",
	public: "Everyone, in Browse",
	unlisted: "Anyone with the link",
};

const isVisibility = (value: string): value is Visibility =>
	(VISIBILITIES as readonly string[]).includes(value);

export function VisibilitySelect({
	className,
	disabled,
	label,
	onPick,
	value,
}: {
	className?: string;
	disabled?: boolean;
	/** The accessible name: whose visibility this is. */
	label: string;
	onPick: (visibility: Visibility) => void;
	value: Visibility;
}) {
	return (
		<OptionSelect
			aria-label={label}
			className={className}
			disabled={disabled}
			onValueChange={(next) => {
				if (isVisibility(next)) {
					onPick(next);
				}
			}}
			options={VISIBILITIES.map((id) => ({ label: NAMES[id], value: id }))}
			value={value}
		/>
	);
}
