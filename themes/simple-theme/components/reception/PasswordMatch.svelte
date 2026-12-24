<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import T from './T.svelte';

	/** Under the repeat field, once both fields have something: whether the two passwords are the same. */
	let { password, repeat }: { password: string; repeat: string } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

{#if repeat && password}
	<p class={['password-match', repeat === password && 'is-met']} aria-live="polite">
		<span class="password-rule-mark">{repeat === password ? '✓' : '✗'}</span>
		<T text={repeat === password ? t('The passwords match.') : t('The passwords are not the same.')} />
	</p>
{/if}
