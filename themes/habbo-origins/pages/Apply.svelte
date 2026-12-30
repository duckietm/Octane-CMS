<script lang="ts">
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplyData, ApplyForm } from '#lib/theme.ts';

	/** habbo-origins' application form for one position: the position beside the letter, in Origins boxes. */
	let { data, form }: { data: ApplyData; form: ApplyForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const position = $derived(data.position);
	let captcha = $state<{ reset: () => void }>();
</script>

<svelte:head><title>{t('Apply for :position', { position: position.name })} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Apply for :position', { position: position.name })}</h1>
	<div class="ho-apply">
		<section class="ho-panel">
			<h2 class="ho-panel-title">{position.name}</h2>
			<div class="ho-panel-body"><p class="ho-position-text">{position.description}</p></div>
		</section>

		<section class="ho-signin ho-frame">
			<h2 class="ho-signin-head">{t('Why should we pick you?')}</h2>
			<div class="ho-signin-body">
				{#if position.status}
					<p class="ho-signin-note">{t('You have already applied for this position.')}</p>
				{:else}
					<form
						method="POST"
						{@attach enhance(() => async ({ result, update }) => {
							await update({ reset: false });
							if (result.type === 'failure') captcha?.reset();
						})}
					>
						{#if form?.error}<p class="ho-signin-error" role="alert">{form.error}</p>{/if}
						<textarea id="content" name="content" class="ho-field ho-apply-text" rows="10" minlength="10" maxlength="5000" required aria-label={t('Why should we pick you?')}></textarea>
						<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />
						<div class="ho-signin-actions"><a href="/community/vacancies" class="ho-signin-link">« {t('Vacancies')}</a><button class="ho-button ho-button-green">{t('Send application')}</button></div>
					</form>
				{/if}
			</div>
		</section>
	</div>
</div>
