<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import { passwordRules } from '#lib/passwordStrength.ts';
	import T from './T.svelte';

	/**
	 * The password rules under the password field, ticked off while the player types (the server's own rules, so a
	 * password with every rule ticked is one the server takes).
	 */
	let { password, id }: { password: string; id: string } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const rules = $derived(passwordRules(password));
</script>

<ul {id} class={['password-rules', password.length > 0 && 'is-typing']} aria-live="polite">
	{#each rules as rule (rule.label)}
		<li class={[rule.met && 'is-met']}>
			<!-- Before typing a plain dot (drawn in CSS: the hotel font has its own picture for the bullet character). -->
			<span class="password-rule-mark">{rule.met ? '✓' : password ? '✗' : ''}</span>
			<T text={t(rule.label)} />
		</li>
	{/each}
</ul>
