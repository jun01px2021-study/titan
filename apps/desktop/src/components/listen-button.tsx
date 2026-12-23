// Plays a sound in the launcher, and stops it.
import { LoaderCircleIcon, PlayIcon, SquareIcon } from "lucide-react";

import {
	listen,
	type SoundSource,
	stopListening,
	useListening,
} from "../lib/sound-player";
import { DlButton } from "./download-item";

export function ListenButton({
	id,
	name,
	source,
}: {
	/** Told apart from every other sound on the page. */
	id: string;
	name: string;
	/** Null when there is nothing to listen to. */
	source: SoundSource | null;
}) {
	const now = useListening();
	if (now?.id === id) {
		return (
			<DlButton
				icon={
					now.loading ? (
						<LoaderCircleIcon className="animate-spin motion-reduce:animate-none" />
					) : (
						<SquareIcon className="fill-current" />
					)
				}
				iconOnly
				label="Stop"
				look="brand"
				name={`Stop ${name}`}
				onClick={stopListening}
			/>
		);
	}
	return (
		<DlButton
			disabled={source === null}
			icon={<PlayIcon className="fill-current" />}
			iconOnly
			label={source === null ? "Nothing to listen to" : "Listen"}
			name={`Listen to ${name}`}
			onClick={() => {
				if (source !== null) {
					listen(id, source);
				}
			}}
		/>
	);
}
