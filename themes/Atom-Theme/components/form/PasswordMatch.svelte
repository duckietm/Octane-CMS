<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** Under the repeat field, once both fields have something: whether the two passwords are the same. */
	let { password, repeat }: { password: string; repeat: string } = $props();
	const t = useTranslator();
</script>

{#if repeat && password}
	<p class={['mt-1 flex items-center gap-x-1 text-xs', repeat === password ? 'text-green-600 dark:text-green-500' : 'text-red-600 dark:text-red-400']} aria-live="polite">
		<span class="w-3 flex-none text-center font-bold">{repeat === password ? '✓' : '✗'}</span>
		{repeat === password ? t()('The passwords match.') : t()('The passwords are not the same.')}
	</p>
{/if}
