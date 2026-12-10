<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * A password field with an eye at its end that shows what was typed (handy on a phone), and hides it again. The
	 * eye is skipped by Tab, so moving through the form goes from field to field.
	 */
	let {
		id,
		name,
		value = $bindable(''),
		autocomplete,
		maxlength = 128,
		describedby
	}: { id: string; name: string; value?: string; autocomplete: 'current-password' | 'new-password'; maxlength?: number; describedby?: string } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let shown = $state(false);
</script>

<span class="password-field">
	<input {id} {name} type={shown ? 'text' : 'password'} {maxlength} {autocomplete} autocapitalize="none" spellcheck="false" bind:value aria-describedby={describedby} />
	<button type="button" class="password-eye" tabindex="-1" aria-controls={id} aria-pressed={shown} aria-label={shown ? t('Hide password') : t('Show password')} title={shown ? t('Hide password') : t('Show password')} onclick={() => (shown = !shown)}>
		<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
			<circle cx="12" cy="12" r="3" />
			{#if shown}<path d="M3 3l18 18" />{/if}
		</svg>
	</button>
</span>
