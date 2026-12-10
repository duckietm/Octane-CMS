<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The atom card: round icon, title, line under it, then the content. */
	let { icon, title, subtitle = '', classes = '', children }: { icon: string; title: string; subtitle?: string; classes?: string; children: Snippet } = $props();
</script>

<section class="flex w-full min-w-0 flex-col gap-y-4 overflow-hidden rounded-lg bg-white p-3 shadow-sm dark:bg-gray-800 {classes}">
	<div class="flex gap-x-2">
		<div class="relative flex max-h-[50px] min-h-[50px] max-w-[50px] min-w-[50px] items-center justify-center rounded-full {icon}"></div>
		<div class="flex min-w-0 flex-col [overflow-wrap:anywhere]">
			<h2 class="font-semibold text-black dark:text-gray-200">{title}</h2>
			{#if subtitle}<p class="dark:text-gray-500">{subtitle}</p>{/if}
		</div>
	</div>
	{@render children()}
</section>
