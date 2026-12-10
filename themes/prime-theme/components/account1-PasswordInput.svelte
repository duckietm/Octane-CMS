<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/** A Prime password field with the eye button that shows the password (data-password-toggle in identity.blade.php). */
	let { name, autocomplete, required = true, placeholder, value = $bindable('') }: { name: string; autocomplete: AutoFill; required?: boolean; placeholder?: string; value?: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	let shown = $state(false);
</script>

<span class="hp-password-input">
	<input type={shown ? 'text' : 'password'} {name} id={name} {autocomplete} {required} {placeholder} bind:value />
	<button type="button" aria-label={shown ? t('Hide password') : t('Show password')} aria-pressed={shown} onclick={() => (shown = !shown)}>👁</button>
</span>
