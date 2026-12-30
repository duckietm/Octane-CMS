<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const rank = $derived(data.rank);
	let color = $state('');
	$effect(() => {
		color = rank.staff_color;
	});
</script>

<PageHead title={rank.rank_name} subtitle={`${t()('Rank')} #${rank.id} · ${rank.players.toLocaleString(data.locale)} ${t()('players')}`}>
	{#snippet actions()}<a href="/housekeeping/ranks" class="hk-btn"><Icon name="back" />{t()('Ranks')}</a>{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={errors.form ?? null} />

<form method="POST" {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
	<Panel title={t()('How the rank looks')} subtitle={data.mayEdit ? '' : t()('You can only change ranks up to your own.')}>
		<fieldset disabled={!data.mayEdit} class="hk-form-grid hk-two max-w-4xl">
			<label class="hk-field"><span class="hk-label">{t()('Name')} <span class="hk-required">*</span></span><input name="rank_name" value={rank.rank_name} maxlength="25" required class="hk-input" aria-invalid={errors.rank_name ? 'true' : undefined} />{#if errors.rank_name}<span class="hk-error">{t()(errors.rank_name)}</span>{/if}</label>
			<label class="hk-field"><span class="hk-label">{t()('Badge')}</span><input name="badge" value={rank.badge} maxlength="12" class="hk-input hk-mono" aria-invalid={errors.badge ? 'true' : undefined} />{#if errors.badge}<span class="hk-error">{t()(errors.badge)}</span>{/if}</label>
			<label class="hk-field hk-span"><span class="hk-label">{t()('Job description')}</span><input name="job_description" value={rank.job_description} maxlength="255" class="hk-input" /><span class="hk-help">{t()('Shown on the staff page.')}</span></label>
			<label class="hk-field"><span class="hk-label">{t()('Staff colour')}</span><span class="flex gap-2"><input type="color" bind:value={color} class="hk-input" /><input name="staff_color" bind:value={color} maxlength="7" class="hk-input hk-mono" /></span>{#if errors.staff_color}<span class="hk-error">{t()(errors.staff_color)}</span>{/if}</label>
			<label class="hk-field"><span class="hk-label">{t()('Staff background')}</span><input name="staff_background" value={rank.staff_background} class="hk-input hk-mono" />{#if errors.staff_background}<span class="hk-error">{t()(errors.staff_background)}</span>{/if}</label>
			<label class="hk-field"><span class="hk-label">{t()('Chat prefix')}</span><input name="prefix" value={rank.prefix} maxlength="5" class="hk-input" /><span class="hk-help">{t()('Up to 5 characters, shown before the name in the hotel chat.')}</span>{#if errors.prefix}<span class="hk-error">{t()(errors.prefix)}</span>{/if}</label>
			<label class="hk-field"><span class="hk-label">{t()('Prefix colour')}</span><input name="prefix_color" value={rank.prefix_color} maxlength="7" placeholder="#ffcc00" class="hk-input hk-mono" />{#if errors.prefix_color}<span class="hk-error">{t()(errors.prefix_color)}</span>{/if}</label>
			<label class="hk-check-row hk-span"><input type="checkbox" name="hidden_rank" checked={rank.hidden_rank === 1} class="hk-check" />{t()('Hidden from the staff page')}</label>
		</fieldset>
		{#snippet footer()}<a href="/housekeeping/ranks" class="hk-btn">{t()('Cancel')}</a><button class="hk-btn hk-btn-primary" disabled={!data.mayEdit}>{t()('Save')}</button>{/snippet}
	</Panel>
</form>
