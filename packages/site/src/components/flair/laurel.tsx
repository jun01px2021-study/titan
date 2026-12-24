/** Laurel leaves: two branches up the sides, open at the top and bottom. */
export const LAUREL_ANGLES = [24, 40, 56, 72, 88, 104, 120];

/** The laurel of a frame, in a box of 132 with the avatar in its middle. */
export function Laurel({
	leaf = 7.5,
	paint = "currentColor",
	thick = 3.2,
}: {
	/** Half the length of a leaf. */
	leaf?: number;
	paint?: string;
	/** Half the width of a leaf. */
	thick?: number;
}) {
	return (
		<g fill={paint}>
			{LAUREL_ANGLES.flatMap((a) => [
				<ellipse
					cx="66"
					cy="122"
					key={`l${a}`}
					rx={leaf}
					ry={thick}
					transform={`rotate(${a} 66 66) rotate(-24 66 122)`}
				/>,
				<ellipse
					cx="66"
					cy="122"
					key={`r${a}`}
					rx={leaf}
					ry={thick}
					transform={`rotate(${-a} 66 66) rotate(24 66 122)`}
				/>,
			])}
			<circle cx="66" cy="123" r={thick} />
		</g>
	);
}
