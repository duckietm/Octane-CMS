<script lang="ts">
	import '../css/hubbo-applications.css';
	import { enhance } from '$app/forms';
	import Captcha from '#lib/components/Captcha.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplyData, ApplyForm } from '#lib/theme.ts';
	import { formatDate } from '../components/prime';
	import { kindLabel, statusLabel } from '../components/community-2-applications';

	/**
	 * The Prime application form (community/applications/show.blade.php): the position, its description, and the form
	 * (the CMS takes one text, "content", and the captcha) or the status of the player's application.
	 */
	let { data, form }: { data: ApplyData; form: ApplyForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const position = $derived(data.position);
	const back = $derived(position.kind === 'team' ? '/community/team-applications' : '/community/staff-applications');
	const deadline = $derived(position.applyTo ? t('Until :date', { date: formatDate(data.locale, position.applyTo) }) : t('No deadline'));
	let captcha = $state<{ reset: () => void }>();
	let busy = $state(false);
</script>

<svelte:head>
	<title>{t('Apply for :position', { position: position.name })} - {data.site.hotelName}</title>
</svelte:head>

<div class="hp-ascend-bg" aria-hidden="true"></div>

<div class="hp-ascend-shell hp-ascend-shell--form hp-prime-page">
	<a class="hp-ascend-back" href={back}>← {t('Back to the application portal')}</a>

	<section class="hp-ascend-form-layout">
		<div class="hp-ascend-form-card">
			<div class="hp-ascend-form-head">
				<span class="hp-ascend-position__badge" style:--accent={position.color ?? '#8edb32'}>
					{#if position.badge}
						<img src={`${data.site.badgesPath}${position.badge}.gif`} alt="" />
					{:else}
						<b>{position.kind === 'rank' ? 'S' : 'T'}</b>
					{/if}
				</span>
				<div>
					<small>{t(kindLabel(position.kind))} · {t('Open')}</small>
					<h1>{position.name}</h1>
					{#if position.groupDescription}<p>{position.groupDescription}</p>{/if}
				</div>
			</div>

			<div class="hp-ascend-position-detail">
				<span>{t('What is it about?')}</span>
				<div class="hp-ascend-rich-text"><p style:white-space="pre-line">{position.description}</p></div>
				<div class="hp-ascend-position__meta hp-ascend-position__meta--compact">
					<span class="hp-ascend-pill hp-ascend-pill--open">{t('Open')}</span>
					<span>{deadline}</span>
				</div>
			</div>

			{#if position.status}
				<div class="hp-ascend-alert hp-ascend-alert--info hp-ascend-status-panel">
					<span>{t('Your application is already in progress')}</span>
					<strong>{t(statusLabel(position.status))}</strong>
					<p>{t('You have already applied for this position.')}</p>
				</div>
			{:else}
				<form
					class="hp-ascend-form"
					method="POST"
					use:enhance={() => {
						busy = true;
						return async ({ result, update }) => {
							await update({ reset: false });
							busy = false;
							if (result.type === 'failure') captcha?.reset();
						};
					}}
				>
					{#if form?.error}<div class="hp-ascend-alert hp-ascend-alert--warning" role="alert">{form.error}</div>{/if}

					<div class="hp-ascend-field">
						<label for="hp-apply-name">{t('Your name')}</label>
						<input id="hp-apply-name" type="text" value={data.user?.username ?? ''} readonly />
					</div>

					<div class="hp-ascend-field">
						<label for="content">{t('Why should we pick you?')}</label>
						<textarea id="content" name="content" minlength="10" maxlength="5000" required placeholder={t('Tell us honestly why you want to join the team, what motivates you and why :position suits you.', { position: position.name })}></textarea>
					</div>

					<Captcha bind:this={captcha} config={data.captcha} locale={data.locale} />

					<label class="hp-ascend-check">
						<input type="checkbox" required />
						<span>{t('I confirm that my answers are honest and that I take the requirements seriously.')}</span>
					</label>

					<button class="hp-ascend-btn hp-ascend-btn--primary hp-ascend-btn--submit" type="submit" disabled={busy}>{t('Send application')}</button>
				</form>
			{/if}
		</div>

		<aside class="hp-ascend-side hp-ascend-side--sticky">
			<div class="hp-ascend-side-card">
				<span>{t('Position')}</span>
				<h3>{position.name}</h3>
				<div class="hp-ascend-position__meta hp-ascend-position__meta--vertical">
					<span class="hp-ascend-pill hp-ascend-pill--open">{t('Open')}</span>
					<span>{deadline}</span>
				</div>
			</div>

			<div class="hp-ascend-side-card">
				<span>{t('Note')}</span>
				<h3>{t('Quality over length')}</h3>
				<p class="hp-ascend-muted">{t('A good application is honest, specific and shows why you really want to help. Copied standard texts will not get you anywhere.')}</p>
			</div>
		</aside>
	</section>
</div>
