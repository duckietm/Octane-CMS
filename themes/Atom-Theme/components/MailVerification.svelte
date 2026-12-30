<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * Account settings → whether the player's email address is confirmed, and a button that mails a link to confirm it.
	 * Shared by every theme's account page (outside its account form: forms do not nest); neutral colours, so it reads
	 * on light and dark themes alike. Hidden when the hotel cannot send mail and the address is not confirmed anyway.
	 */
	let { check }: { check: { available: boolean; verified: boolean; hasMail: boolean } } = $props();
	const t = useTranslator();
	const result = $derived(page.form?.action === 'verifyMail' ? (page.form as { success?: string; errors?: { verifyMail?: string } }) : null);
</script>

{#if check.hasMail && (check.verified || check.available)}
	<div class="mail-verification flex flex-wrap items-center gap-2 rounded border border-current/15 bg-current/5 p-3 text-sm">
		{#if check.verified}
			<span class="font-semibold">✓ {t()('Your email address is confirmed.')}</span>
		{:else}
			<span class="min-w-0 flex-1">{t()('Your email address is not confirmed yet. Confirming it shows it is yours, so it can be trusted to get your account back.')}</span>
			<form method="POST" action="?/verifyMail" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
				<button class="rounded border border-current/30 px-3 py-1.5 font-semibold hover:bg-current/10">{t()('Send me a link')}</button>
			</form>
		{/if}
		{#if result?.success}<p class="w-full font-semibold" role="status">{result.success}</p>{/if}
		{#if result?.errors?.verifyMail}<p class="w-full font-semibold" role="alert">{result.errors.verifyMail}</p>{/if}
	</div>
{/if}
