// Download progress and network speed (#1928): the card in the sidebar, on
// every page while something downloads, and the speeds on Downloads. The
// upload is only tested on a click, and nothing is measured while TF2 runs.
import {
	useIsMutating,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { cn } from "cn";
import { DownloadIcon, GaugeIcon } from "lucide-react";
import { toast } from "sonner";

import { cityOf } from "../lib/data-centres";
import { useTf2Open } from "../lib/game-run";
import {
	downloadLine,
	downloadNow,
	leftText,
	percentOf,
	speedText,
} from "../lib/network-speed";
import {
	keys,
	useContent,
	useContentProgress,
	useServedFrom,
} from "../lib/queries";
import { call, errorMessage } from "../lib/tauri";
import { DlButton } from "./download-item";
import { useInstalls } from "./install-provider";
import { isPackRunning } from "./pack-controls";

function useDownloadNow() {
	const packs = useContent().data?.packs ?? [];
	const progress = useContentProgress();
	const { queued } = useInstalls();
	const taken = packs.filter(
		(p) => isPackRunning(p, progress[p.key]) || queued.includes(p.key)
	);
	return downloadNow(taken, progress, queued.length > 0);
}

/** In the sidebar while something downloads; opens Downloads. */
export function SidebarDownload({
	onOpen,
	rail,
}: {
	onOpen: () => void;
	/** The narrow window's rail of icons: the percentage alone. */
	rail: boolean;
}) {
	const now = useDownloadNow();
	const playing = useTf2Open();
	if (!now) {
		return null;
	}
	const percent = percentOf(now);
	const line = downloadLine(now, playing);
	const share = percent === null ? "" : `${percent}%`;
	return (
		<button
			className={cn(
				"block rounded-2xl bg-tint text-left tabular-nums outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring",
				rail ? "mx-auto w-12 px-1.5 py-2" : "w-full px-4 py-3"
			)}
			data-tip-side={rail ? "right" : undefined}
			onClick={onOpen}
			title={rail ? `Downloading · ${line}` : "Open Downloads"}
			type="button"
		>
			<span
				className={cn(
					"flex items-center font-semibold",
					rail ? "flex-col gap-1 text-[11px]" : "gap-2 text-[13px]"
				)}
			>
				<DownloadIcon aria-hidden="true" className="size-4 shrink-0" />
				<span className={rail ? "sr-only" : "min-w-0 flex-1 truncate"}>
					Downloading
				</span>
				<span>{share}</span>
			</span>
			<span
				aria-hidden="true"
				className={cn(
					"block h-1 overflow-hidden rounded-full bg-foreground/15",
					rail ? "mt-1.5" : "mt-2"
				)}
			>
				<span
					className="block h-full rounded-full bg-brand"
					style={{ width: `${percent ?? 0}%` }}
				/>
			</span>
			<span
				className={
					rail ? "sr-only" : "mt-2 block text-muted-foreground text-xs"
				}
			>
				{line}
			</span>
		</button>
	);
}

function Fact({
	label,
	note,
	value,
}: {
	label: string;
	note?: string | null;
	value: string;
}) {
	return (
		<div className="min-w-0">
			<dt className="text-[13px] text-muted-foreground">{label}</dt>
			<dd className="font-semibold text-[15px] tabular-nums">
				{value}
				{note ? (
					<span className="block font-normal text-[13px] text-muted-foreground">
						{note}
					</span>
				) : null}
			</dd>
		</div>
	);
}

/** The words for the download: its speed and time left, or why there is none. */
function downloadFact(
	now: ReturnType<typeof useDownloadNow>,
	playing: boolean
): { note?: string | null; value: string } {
	if (!now) {
		return { value: "Nothing is downloading" };
	}
	if (playing) {
		return { value: "Not measured" };
	}
	if (now.bytesPerSec > 0) {
		return { note: leftText(now), value: speedText(now.bytesPerSec) };
	}
	return { value: now.done > 0 ? "Measuring…" : "Starting…" };
}

/** On Downloads: both speeds, and where the packs come from. */
export function NetworkSpeed() {
	const now = useDownloadNow();
	const playing = useTf2Open();
	const servedFrom = useServedFrom();
	const client = useQueryClient();
	// Only ever filled by the test below, and kept until the launcher closes.
	const { data: upload } = useQuery<number | null>({
		enabled: false,
		gcTime: Number.POSITIVE_INFINITY,
		initialData: null,
		queryFn: () => null,
		queryKey: keys.uploadSpeed,
	});
	const test = useMutation({
		mutationFn: () => call("test_upload_speed"),
		mutationKey: keys.uploadSpeed,
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (speed) => client.setQueryData(keys.uploadSpeed, speed),
	});
	// Still true after leaving the page and coming back during a test.
	const testing = useIsMutating({ mutationKey: keys.uploadSpeed }) > 0;
	const tested = upload ? speedText(upload) : "Not tested yet";
	return (
		<section
			aria-label="Network speed"
			className="mb-[26px] rounded-[20px] bg-card px-[18px] py-3.5"
		>
			<div className="flex flex-wrap items-start gap-x-6 gap-y-3">
				<dl className="grid min-w-0 flex-1 basis-96 grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-6 gap-y-3">
					<Fact label="Download speed" {...downloadFact(now, playing)} />
					<Fact
						label="Upload speed"
						note={upload && !testing ? "From your last test" : null}
						value={testing ? "Testing…" : tested}
					/>
					<Fact
						label="Packs come from"
						value={servedFrom ? cityOf(servedFrom) : "Known after a download"}
					/>
				</dl>
				<DlButton
					disabled={playing || testing}
					icon={<GaugeIcon />}
					label="Test upload"
					onClick={() => test.mutate()}
				/>
			</div>
			<p className="mt-3 text-[13px] text-muted-foreground">
				{playing
					? "Speeds aren't measured while TF2 runs."
					: "The upload test sends about 4 MB to titan.tf."}
			</p>
		</section>
	);
}
