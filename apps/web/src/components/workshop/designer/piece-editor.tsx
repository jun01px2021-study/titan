"use client";

import type { DesignerKind } from "@hype/contracts/workshop-designer";

import { useMe } from "@/hooks/use-me";

import type { DesignPatch, DesignState } from "./designer-state";
import { FrameEditor } from "./frame-editor";
import { NameStyleEditor } from "./name-style-editor";
import { NameplateEditor } from "./nameplate-editor";

/** The editor of a look of the website (#1630). A chunk of its own. */
export function PieceEditor({
	kind,
	state,
	update,
}: {
	kind: DesignerKind;
	state: DesignState;
	update: (patch: DesignPatch) => void;
}) {
	const { data: me } = useMe();
	const { frame, nameplate, nameStyle } = state.pieces;
	switch (kind.piece) {
		case "frame":
			return <FrameEditor piece={frame} update={update} />;
		case "nameplate":
			return <NameplateEditor piece={nameplate} update={update} />;
		case "nameStyle":
			return (
				<NameStyleEditor
					ink={state.nameInk}
					// Another saved design opens with its own kind of fonts.
					key={state.editing.nameStyle}
					name={me?.profile?.name || "Your name"}
					piece={nameStyle}
					update={update}
				/>
			);
		default:
			return null;
	}
}
