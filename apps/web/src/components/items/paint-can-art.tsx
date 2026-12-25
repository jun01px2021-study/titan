import { parseTitleGradient } from "@hype/contracts/title-gradient-spec";

import { canLookOf, isTeamPaint, specSolid } from "../paint/paint-look";
import { Frame, Prop } from "./generated-art";

/**
 * A Paint Can's picture (#1357): the two drawn cans (public/art/drawn/cans)
 * in the can's paint, the way TF2 draws its paint cans.
 *  - A solid paint fills both cans.
 *  - A team paint (TF2's RED and BLU pair) puts one team's colour in each
 *    can, like TF2's own team paint icons.
 *  - A gradient flows through both cans, half a loop apart, and the Custom
 *    Paint Can flows through every colour, since it holds any of them.
 */
export function PaintCanArt({
	name,
	fn,
}: {
	name: string;
	/** The can's key (the item's `function`, or a shop item's `effect`). */
	fn: string | null | undefined;
}) {
	const look = canLookOf({ function: fn, name, type: "Paint Can" });
	const gradient = look ? parseTitleGradient(look.spec) : null;
	if (look && gradient && isTeamPaint(look)) {
		const [red, blu] = gradient.stops;
		return (
			<Frame label={name}>
				<Prop name="cans" paints={{ a: `#${red}`, b: `#${blu ?? red}` }} />
			</Frame>
		);
	}
	if (gradient) {
		return (
			<Frame label={name}>
				<Prop
					flows={{ a: { gradient }, b: { gradient, phase: 0.5 } }}
					name="cans"
					paints={{}}
				/>
			</Frame>
		);
	}
	const solid = specSolid(look?.spec) ?? "#8C8273";
	return (
		<Frame label={name}>
			<Prop name="cans" paints={{ a: solid, b: solid }} />
		</Frame>
	);
}
