<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * Settings: whether the website wears the seasons and events (housekeeping: Themes → Designs): asked per design,
	 * always or never. Self-styled, so it fits every theme.
	 */
	let { mode, back = '/user/settings/account' }: { mode: string | null; back?: string } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const options = $derived([
		['ask', t('Ask me'), t('Your dashboard asks you about every new design.')],
		['always', t('Always join'), t('The website wears every season and event right away.')],
		['never', t('Never'), t('The website always keeps its normal look.')]
	]);
</script>

<form method="POST" action="/user/design?/mode" class="dsm">
	<input type="hidden" name="back" value={back} />
	<h2 class="dsm-title">🎨 {t('Seasonal designs')}</h2>
	<p class="dsm-help">{t('Christmas, summer, events: choose whether the website changes its look with them.')}</p>
	<div class="dsm-options">
		{#each options as [value, title, help] (value)}
			<label class="dsm-option">
				<input type="radio" name="mode" {value} checked={(mode ?? 'ask') === value} />
				<span><b>{title}</b><small>{help}</small></span>
			</label>
		{/each}
	</div>
	<button class="dsm-save">{t('Save')}</button>
</form>

<style>
	.dsm {
		padding: 14px;
		border: 1px solid rgb(0 0 0 / 0.12);
		border-radius: 10px;
		background: #fff;
		color: #1f2937;
	}
	:global(.dark) .dsm {
		border-color: rgb(255 255 255 / 0.12);
		background: #1f2937;
		color: #f3f4f6;
	}
	.dsm-title {
		margin: 0;
		font-size: 16px;
		font-weight: 800;
		color: inherit;
	}
	.dsm-help {
		margin: 2px 0 10px;
		font-size: 13px;
		opacity: 0.75;
	}
	.dsm-options {
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
	}
	.dsm-option {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		padding: 10px;
		border: 2px solid rgb(0 0 0 / 0.1);
		border-radius: 8px;
		cursor: pointer;
	}
	.dsm-option:has(input:checked) {
		border-color: #1e8ad6;
		background: rgb(30 138 214 / 0.08);
	}
	.dsm-option input {
		margin-top: 3px;
	}
	.dsm-option span {
		min-width: 0;
		overflow-wrap: anywhere;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 13px;
	}
	.dsm-option small {
		font-size: 12px;
		opacity: 0.75;
	}
	.dsm-save {
		margin-top: 10px;
		padding: 7px 16px;
		border: 0;
		border-radius: 8px;
		background: #1e8ad6;
		color: #fff;
		font-weight: 700;
		cursor: pointer;
	}
	.dsm-save:hover {
		background: #2a9be8;
	}
</style>
