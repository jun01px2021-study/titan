import { cn } from "cn";
import type * as React from "react";

function MessageGroup({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn("flex min-w-0 flex-col gap-2", className)}
			data-slot="message-group"
			{...props}
		/>
	);
}

function Message({
	className,
	align = "start",
	...props
}: React.ComponentProps<"div"> & { align?: "start" | "end" }) {
	return (
		<div
			className={cn(
				"group/message relative flex w-full min-w-0 gap-2 text-sm has-data-[slot=message-footer]:[--message-lift:0_-2rem] has-data-[variant=ghost]:[--message-inset:0px] data-[align=end]:flex-row-reverse",
				className
			)}
			data-align={align}
			data-slot="message"
			{...props}
		/>
	);
}

function MessageAvatar({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"flex w-fit min-w-8 shrink-0 items-center justify-center self-end overflow-hidden rounded-full bg-muted [translate:var(--message-lift,none)]",
				className
			)}
			data-slot="message-avatar"
			{...props}
		/>
	);
}

function MessageContent({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"wrap-break-word flex w-full min-w-0 flex-col gap-2.5 group-data-[align=end]/message:*:data-slot:self-end",
				className
			)}
			data-slot="message-content"
			{...props}
		/>
	);
}

function MessageHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"flex min-w-0 max-w-full items-center px-(--message-inset,0.75rem) font-medium text-muted-foreground text-xs",
				className
			)}
			data-slot="message-header"
			{...props}
		/>
	);
}

function MessageFooter({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"flex min-w-0 max-w-full items-center px-(--message-inset,0.75rem) font-medium text-muted-foreground text-xs group-data-[align=end]/message:justify-end",
				className
			)}
			data-slot="message-footer"
			{...props}
		/>
	);
}

export {
	Message,
	MessageAvatar,
	MessageContent,
	MessageFooter,
	MessageGroup,
	MessageHeader,
};
