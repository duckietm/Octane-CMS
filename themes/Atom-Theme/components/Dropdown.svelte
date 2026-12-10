<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: Snippet;
		children: Snippet;
		icon?: string;
		active?: boolean;
		uppercase?: boolean;
		classes?: string;
		/** Open towards the left, for a menu at the right edge. */
		end?: boolean;
	}

	let { label, children, icon, active = false, uppercase = false, classes = '', end = false }: Props = $props();
	let open = $state(false);
	let root: HTMLDivElement | undefined = $state();
	const id = `dropdown-${Math.random().toString(36).slice(2, 9)}`;

	const outside = (event: PointerEvent) => {
		if (open && root && !root.contains(event.target as Node)) open = false;
	};
</script>

<svelte:window onpointerdown={outside} onkeydown={(event) => event.key === 'Escape' && (open = false)} />

<div
	bind:this={root}
	class={[
		'relative z-5 text-[14px] font-semibold text-black transition duration-200 ease-in-out md:h-[60px] md:border-b-4! md:border-transparent! md:hover:border-b-[var(--atom-accent,#eeb425)]! dark:text-gray-200',
		classes,
		active && 'md:border-b-[var(--atom-accent,#eeb425)]!'
	]}
>
	<button type="button" class={['flex h-full items-center md:gap-2', uppercase && 'uppercase']} aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}>
		{#if icon}<i class="navigation-icon hidden lg:inline-flex {icon}"></i>{/if}
		{@render label()}
		<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-gray-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
			<path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" />
		</svg>
	</button>

	{#if open}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div {id} class={['mx-auto mt-2 w-fit min-w-[150px] overflow-hidden whitespace-nowrap rounded bg-white shadow-sm md:absolute md:z-10 md:mx-0 md:w-auto dark:bg-gray-800', end ? 'md:right-0' : 'md:left-0']} onclick={() => (open = false)}>
			{@render children()}
		</div>
	{/if}
</div>
