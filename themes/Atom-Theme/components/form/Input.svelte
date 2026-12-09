<script lang="ts">
	interface Props {
		name: string;
		type?: string;
		value?: string;
		placeholder?: string;
		error?: string | null;
		autofocus?: boolean;
		autocomplete?: HTMLInputElement['autocomplete'];
		required?: boolean;
		oninput?: (event: Event) => void;
	}

	let { name, type = 'text', value = $bindable(''), placeholder = '', error = null, autofocus = false, autocomplete, required = true, oninput }: Props = $props();
</script>

<!-- svelte-ignore a11y_autofocus -->
<input
	id={name}
	{name}
	{type}
	bind:value
	{oninput}
	{placeholder}
	{required}
	{autofocus}
	autocomplete={autocomplete ?? (name as HTMLInputElement['autocomplete'])}
	aria-invalid={error ? 'true' : undefined}
	class={['w-full rounded border-4 border-gray-200 focus:border-[var(--atom-accent,#eeb425)] focus:ring-0 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200', error && 'border-red-600']}
/>
{#if error}
	<p class="mt-1 text-xs italic text-red-500">{error}</p>
{/if}
