<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import { passwordRules } from '#lib/passwordStrength.ts';

	/**
	 * The password rules under the password field, ticked off while the player types (the server's own rules, so a
	 * password with every rule ticked is one the server takes).
	 */
	let { password, id }: { password: string; id: string } = $props();
	const t = useTranslator();
	const rules = $derived(passwordRules(password));
</script>

<ul {id} class="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2" aria-live="polite">
	{#each rules as rule (rule.label)}
		<li class={['flex items-center gap-x-1', rule.met ? 'text-green-600 dark:text-green-500' : password ? 'text-red-600 dark:text-red-400' : 'text-gray-500']}>
			<span class="w-3 flex-none text-center font-bold">{rule.met ? '✓' : password ? '✗' : '•'}</span>
			{t()(rule.label)}
		</li>
	{/each}
</ul>
