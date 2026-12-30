<script lang="ts">
	import { enhance } from '$app/forms';
	import DateTime24 from '#lib/housekeeping/DateTime24.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/**
	 * Site designs (seasons and events) as picture cards: pick one to edit it below (pictures, colours, how it goes
	 * live and a message on the dashboard), or start a new one.
	 */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();

	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	type Draft = NonNullable<PageData['selected']>;
	const source = $derived<Draft | null>(form && 'values' in form && form.values ? (form.values as Draft) : data.selected);

	// The form's values, kept here so the preview follows every change.
	let draft = $state<Draft | null>(null);
	$effect(() => {
		draft = source ? { ...source } : null;
	});

	const COLOURS = [
		['accent', 'Accent colour'],
		['secondary', 'Second colour'],
		['surface', 'Card colour'],
		['surface_raised', 'Raised card colour'],
		['surface_deep', 'Page colour']
	] as const;

	/** How a design goes live, in a few words for its card. */
	const when = (design: PageData['designs'][number]) => {
		if (!design.enabled) return t()('Off');
		if (design.schedule === 'manual') return t()('On');
		if (design.schedule === 'yearly') return design.starts_on || design.ends_on ? `${design.starts_on || '01-01'} – ${design.ends_on || '12-31'}` : t()('All year');
		return `${design.starts_at.replace('T', ' ') || '…'} – ${design.ends_at.replace('T', ' ') || '…'}`;
	};
	const banner = (background: string, accent: string, deep: string) =>
		background ? `url("${background.replace(/["\\]/g, '')}")` : `linear-gradient(135deg, ${accent}, ${deep})`;
	/** A link on this page, for the chosen theme. */
	const here = (query: string) => `?theme=${encodeURIComponent(data.theme)}${query ? `&${query}` : ''}`;
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={t()('Designs')} subtitle={t()('Seasons and events the site can wear: background, logo, colours and when they go live.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Theme')}>
			{#each data.themes as name (name)}
				<a href={`?theme=${encodeURIComponent(name)}`} class="hk-tab" aria-current={data.theme === name ? 'page' : undefined}>{name === '*' ? t()('All themes') : name}{#if name === data.active}&nbsp;★{/if}</a>
			{/each}
		</nav>
		<a href="/housekeeping/themes" class="hk-btn"><Icon name="back" />{t()('Theme settings')}</a>
		<a href={here('new')} class="hk-btn hk-btn-primary">{t()('New design')}</a>
	{/snippet}
</PageHead>

<Flash success={data.saved ? t()('The design was saved. The site shows it now.') : null} error={errors.form ?? null} />

<Panel
	title={`${t()('Choose a design')} · ${data.theme === '*' ? t()('All themes') : data.theme}`}
	subtitle={data.theme === '*'
		? t()('Worn by every theme. A live design of the theme itself with a higher priority (or the same) goes first. Players choose in their settings whether they wear them.')
		: data.theme === data.active
		? t()('Of the designs that are live, the one with the highest priority is shown. Players choose in their settings whether they wear them (always, never, or when asked).')
		: t()('This theme is not in use (THEME in .env): its designs show once it is.')}
>
	<div class="hk-designs">
		{#each data.designs as design (design.id)}
			<a href={here(`design=${design.id}`)} class={['hk-design', data.selected?.id === design.id && 'is-selected']} aria-current={data.selected?.id === design.id ? 'true' : undefined}>
				<span class="hk-design__banner" style:background-image={banner(design.background, design.accent, design.surface_deep)}>
					{#if design.live}<b class="hk-design__live">{t()('Live')}</b>{/if}
					{#if data.selected?.id === design.id}<span class="hk-design__check" aria-hidden="true">✓</span>{/if}
				</span>
				<span class="hk-design__bar" style:background={design.surface_deep}>
					<span class="hk-design__logo" style:background={design.surface_raised}>
						{#if design.logo}<img src={design.logo} alt="" />{:else}<i style:background={design.accent}></i>{/if}
					</span>
					<span class="hk-design__text">
						<strong>{design.name}</strong>
						<small>{design.description || design.slug}</small>
					</span>
					<span class="hk-design__meta">
						<span class="hk-design__swatches">{#each [design.accent, design.secondary, design.surface] as colour, index (index)}<i style:background={colour}></i>{/each}</span>
						<small class={[design.enabled ? 'is-on' : 'is-off']}>{when(design)}</small>
					</span>
				</span>
			</a>
		{/each}
		<a href={here('new')} class={['hk-design hk-design--new', data.selected && data.selected.id === null && 'is-selected']}>
			<span>+</span>
			<strong>{t()('New design')}</strong>
			<small>{t()('Your own season or event')}</small>
		</a>
	</div>
</Panel>

{#if draft}
	<form method="POST" action="?/save" enctype="multipart/form-data" {@attach enhance(keep)} id="design-form">
		<input type="hidden" name="id" value={draft.id ?? ''} />

		<Panel title={draft.id === null ? t()('New design') : draft.name} subtitle={t()('Name, pictures and colours.')}>
			<div class="hk-design-editor">
				<div class="hk-form-grid">
					<label class="hk-field">
						<span class="hk-label">{t()('Name')}</span>
						<input name="name" bind:value={draft.name} required maxlength="100" class="hk-input" />
						{#if errors.name}<span class="hk-error">{errors.name}</span>{/if}
					</label>
					<label class="hk-field">
						<span class="hk-label">{t()('Key')}</span>
						<input name="slug" bind:value={draft.slug} required maxlength="64" pattern="[a-z0-9_\-]{'{'}2,64{'}'}" class="hk-input hk-mono" />
						<span class="hk-help">{t()('Lower case letters, digits, - or _.')}{#if data.effects.length}{' '}{t()('This theme has extra effects for: :keys.', { keys: data.effects.join(', ') })}{/if}</span>
						{#if errors.slug}<span class="hk-error">{errors.slug}</span>{/if}
					</label>
					<label class="hk-field">
						<span class="hk-label">{t()('Shown in')}</span>
						<select name="theme" class="hk-input">
							{#each data.themes as name (name)}<option value={name} selected={name === data.theme}>{name === '*' ? t()('All themes') : name}{name === data.active ? ' ★' : ''}</option>{/each}
						</select>
						<span class="hk-help">{t()('All themes: every theme wears it. ★ is the theme in use.')}</span>
					</label>
					<label class="hk-field">
						<span class="hk-label">{t()('Description')}</span>
						<textarea name="description" bind:value={draft.description} maxlength="255" rows="2" class="hk-input"></textarea>
						{#if errors.description}<span class="hk-error">{errors.description}</span>{/if}
					</label>

					<div class="hk-field">
						<span class="hk-label">{t()('Background picture')}</span>
						<input name="background" bind:value={draft.background} placeholder="/storage/themes/... {t()('or')} https://..." class="hk-input hk-mono" />
						<input type="file" name="background_file" accept="image/png,image/jpeg,image/gif,image/webp" class="hk-input" aria-label={t()('Upload a background picture')} />
						<span class="hk-help">{t()('A wide picture (about 1920 × 1080). An upload replaces the address.')}</span>
						{#if errors.background}<span class="hk-error">{errors.background}</span>{/if}
					</div>
					<div class="hk-field">
						<span class="hk-label">{t()('Logo')}</span>
						<input name="logo" bind:value={draft.logo} placeholder={t()('Empty: the normal logo')} class="hk-input hk-mono" />
						<input type="file" name="logo_file" accept="image/png,image/jpeg,image/gif,image/webp" class="hk-input" aria-label={t()('Upload a logo')} />
						{#if errors.logo}<span class="hk-error">{errors.logo}</span>{/if}
					</div>

					<fieldset class="hk-field">
						<legend class="hk-label mb-1.5">{t()('Colours')}</legend>
						<div class="hk-design-colours">
							{#each COLOURS as [key, label] (key)}
								<label>
									<input type="color" name={key} bind:value={draft[key]} />
									<span>{t()(label)}<small class="hk-mono">{draft[key]}</small></span>
								</label>
							{/each}
						</div>
						{#each COLOURS as [key] (key)}{#if errors[key]}<span class="hk-error">{errors[key]}</span>{/if}{/each}
					</fieldset>
				</div>

				<!-- What the site will look like: the colours on the picture, as a card and a button. -->
				<aside class="hk-design-preview" aria-label={t()('Preview')} style:background-color={draft.surface_deep}>
					<span class="hk-design-preview__picture" style:background-image={banner(draft.background, draft.accent, draft.surface_deep)}></span>
					<span class="hk-design-preview__nav" style:background={draft.surface}>
						{#if draft.logo}<img src={draft.logo} alt="" />{:else}<b style:color={draft.accent}>LOGO</b>{/if}
						<i style:background={draft.accent}></i>
					</span>
					<span class="hk-design-preview__card" style:background={draft.surface} style:border-color={draft.accent}>
						<small style:color={draft.accent}>{t()('Preview')}</small>
						<strong>{draft.name || t()('New design')}</strong>
						<span style:background={draft.surface_raised}>{draft.description || t()('Description')}</span>
						<em style:background={`linear-gradient(135deg, ${draft.accent}, ${draft.secondary})`}>{t()('Enter hotel')}</em>
					</span>
				</aside>
			</div>
		</Panel>

		<Panel title={t()('Publishing')} subtitle={t()('Choose how the design goes live. The switch below turns it on or off in every mode.')}>
			<div class="hk-publish">
				{#each [['manual', 'Manual', 'Live while switched on, until you switch it off.'], ['yearly', 'Every year', 'Live every year between two days (for seasons).'], ['once', 'Fixed period', 'Starts and ends by itself, to the minute (for events).']] as [value, title, help] (value)}
					<label class={['hk-publish__option', draft.schedule === value && 'is-chosen']}>
						<input type="radio" name="schedule" {value} bind:group={draft.schedule} />
						<span><strong>{t()(title)}</strong><small>{t()(help)}</small></span>
					</label>
				{/each}
			</div>

			{#if draft.schedule === 'yearly'}
				<div class="hk-form-grid hk-publish__dates">
					<label class="hk-field">
						<span class="hk-label">{t()('From (MM-DD)')}</span>
						<input name="starts_on" bind:value={draft.starts_on} placeholder="12-01" maxlength="5" class="hk-input hk-mono" />
						{#if errors.starts_on}<span class="hk-error">{errors.starts_on}</span>{/if}
					</label>
					<label class="hk-field">
						<span class="hk-label">{t()('Until (MM-DD)')}</span>
						<input name="ends_on" bind:value={draft.ends_on} placeholder="12-26" maxlength="5" class="hk-input hk-mono" />
						<span class="hk-help">{t()('May be earlier than the start: then it runs past New Year (12-27 until 02-28). Both empty: all year.')}</span>
						{#if errors.ends_on}<span class="hk-error">{errors.ends_on}</span>{/if}
					</label>
				</div>
			{:else}
				<input type="hidden" name="starts_on" value={draft.starts_on} />
				<input type="hidden" name="ends_on" value={draft.ends_on} />
			{/if}
			{#if draft.schedule === 'once'}
				<div class="hk-form-grid hk-publish__dates">
					<label class="hk-field">
						<span class="hk-label">{t()('Starts')}</span>
						<DateTime24 name="starts_at" value={draft.starts_at} invalid={!!errors.starts_at} />
						{#if errors.starts_at}<span class="hk-error">{errors.starts_at}</span>{/if}
					</label>
					<label class="hk-field">
						<span class="hk-label">{t()('Ends')}</span>
						<DateTime24 name="ends_at" value={draft.ends_at} invalid={!!errors.ends_at} />
						<span class="hk-help">{t()('In the server time. Empty: it keeps running.')}</span>
						{#if errors.ends_at}<span class="hk-error">{errors.ends_at}</span>{/if}
					</label>
				</div>
			{:else}
				<input type="hidden" name="starts_at" value={draft.starts_at} />
				<input type="hidden" name="ends_at" value={draft.ends_at} />
			{/if}

			<label class="hk-publish__switch">
				<span><strong>{t()('Publish this design')}</strong><small>{t()('Switched off, the site goes back to its normal look (or the next live design).')}</small></span>
				<input type="checkbox" name="enabled" bind:checked={draft.enabled} class="hk-check" />
			</label>

			<label class="hk-field hk-publish__priority">
				<span class="hk-label">{t()('Priority')}</span>
				<input type="number" name="priority" bind:value={draft.priority} min="-1000" max="1000" class="hk-input" />
				<span class="hk-help">{t()('Higher wins when several designs are live at once (Christmas over Winter).')}</span>
				{#if errors.priority}<span class="hk-error">{errors.priority}</span>{/if}
			</label>
		</Panel>

		<Panel title={t()('Offer on the dashboard')} subtitle={t()('Players who decide per design see this on their dashboard while the design is live, with "Use this design" and "No thanks". Empty: the name and description are shown.')}>
			<div class="hk-form-grid">
				<label class="hk-field">
					<span class="hk-label">{t()('Headline')}</span>
					<input name="offer_title" bind:value={draft.offer_title} maxlength="100" class="hk-input" />
					{#if errors.offer_title}<span class="hk-error">{errors.offer_title}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Description')}</span>
					<textarea name="offer_text" bind:value={draft.offer_text} maxlength="500" rows="3" class="hk-input"></textarea>
					{#if errors.offer_text}<span class="hk-error">{errors.offer_text}</span>{/if}
				</label>
			</div>
			{#snippet footer()}
				{#if draft?.id !== null}
					<button type="submit" form="design-delete" class="hk-btn hk-btn-danger mr-auto" onclick={(event) => !confirm(t()('Delete this design?')) && event.preventDefault()}>{t()('Delete')}</button>
				{/if}
				{#if draft?.offer_key}<span class="hk-help mr-3 hk-mono" title={t()('Changes when the design is switched on or its dates change: players are asked again.')}>{t()('Publication')}: {draft.offer_key}</span>{/if}
				<a href={here('')} class="hk-btn">{t()('Cancel')}</a>
				<button class="hk-btn hk-btn-primary">{t()('Save design')}</button>
			{/snippet}
		</Panel>
	</form>
	{#if draft.id !== null}
		<form method="POST" action="?/delete" id="design-delete" hidden><input type="hidden" name="id" value={draft.id} /><input type="hidden" name="theme" value={data.theme} /></form>
	{/if}
{/if}

<style>
	.hk-designs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr));
		gap: 14px;
	}

	.hk-design {
		position: relative;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 2px solid transparent;
		border-radius: 16px;
		background: #0d1410;
		color: #fff;
		text-decoration: none;
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
		transition: transform 0.15s ease, border-color 0.15s ease;
	}

	.hk-design:hover {
		transform: translateY(-2px);
	}

	.hk-design.is-selected {
		border-color: #8edb32;
	}

	.hk-design__banner {
		position: relative;
		height: 120px;
		background-size: cover;
		background-position: center;
	}

	.hk-design__live {
		position: absolute;
		top: 10px;
		left: 10px;
		padding: 3px 9px;
		border-radius: 999px;
		background: #8edb32;
		color: #0b1405;
		font-size: 11px;
		font-weight: 900;
		text-transform: uppercase;
	}

	.hk-design__check {
		position: absolute;
		top: 10px;
		right: 10px;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: #fff;
		color: #111;
		font-weight: 900;
	}

	.hk-design__bar {
		display: grid;
		grid-template-columns: 76px minmax(0, 1fr) auto;
		align-items: center;
		gap: 14px;
		padding: 12px 14px;
	}

	.hk-design__logo {
		display: grid;
		place-items: center;
		height: 48px;
		border-radius: 12px;
		overflow: hidden;
	}

	.hk-design__logo img {
		max-width: 90%;
		max-height: 40px;
		object-fit: contain;
	}

	.hk-design__logo i {
		width: 18px;
		height: 18px;
		border-radius: 50%;
	}

	.hk-design__text strong,
	.hk-design__text small {
		display: block;
	}

	.hk-design__text strong {
		font-size: 14px;
		font-weight: 800;
	}

	.hk-design__text small {
		overflow: hidden;
		color: rgba(255, 255, 255, 0.72);
		font-size: 12px;
		line-height: 1.35;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	.hk-design__meta {
		display: grid;
		justify-items: end;
		gap: 6px;
	}

	.hk-design__swatches {
		display: flex;
		gap: 3px;
	}

	.hk-design__swatches i {
		width: 14px;
		height: 14px;
		border: 1px solid rgba(255, 255, 255, 0.3);
		border-radius: 50%;
	}

	.hk-design__meta small {
		white-space: nowrap;
		font-size: 11px;
		font-weight: 800;
	}

	.hk-design__meta .is-on {
		color: #8edb32;
	}

	.hk-design__meta .is-off {
		color: rgba(255, 255, 255, 0.5);
	}

	.hk-design--new {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 4px;
		min-height: 196px;
		border: 2px dashed var(--hk-border, #cbd5e1);
		background: transparent;
		color: inherit;
		box-shadow: none;
	}

	.hk-design--new span {
		font-size: 34px;
		font-weight: 300;
	}

	.hk-design--new small {
		opacity: 0.7;
	}

	.hk-design-editor {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 340px;
		gap: 24px;
		align-items: start;
	}

	.hk-design-colours {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 10px;
	}

	.hk-design-colours label {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px;
		border: 1px solid var(--hk-border, #e2e8f0);
		border-radius: 10px;
		cursor: pointer;
	}

	.hk-design-colours input {
		width: 36px;
		height: 36px;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	.hk-design-colours span {
		display: grid;
		font-size: 13px;
		font-weight: 600;
	}

	.hk-design-colours small {
		font-size: 11px;
		opacity: 0.7;
	}

	.hk-design-preview {
		position: sticky;
		top: 16px;
		display: grid;
		gap: 10px;
		padding: 12px;
		border-radius: 16px;
		overflow: hidden;
		color: #fff;
	}

	.hk-design-preview__picture {
		height: 120px;
		border-radius: 10px;
		background-size: cover;
		background-position: center;
	}

	.hk-design-preview__nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 40px;
		padding: 0 12px;
		border-radius: 10px;
	}

	.hk-design-preview__nav img {
		max-height: 28px;
	}

	.hk-design-preview__nav b {
		font-size: 13px;
	}

	.hk-design-preview__nav i {
		width: 54px;
		height: 18px;
		border-radius: 6px;
	}

	.hk-design-preview__card {
		display: grid;
		gap: 8px;
		padding: 14px;
		border: 1px solid;
		border-radius: 12px;
	}

	.hk-design-preview__card small {
		font-size: 10px;
		font-weight: 900;
		text-transform: uppercase;
	}

	.hk-design-preview__card strong {
		font-size: 18px;
	}

	.hk-design-preview__card span {
		padding: 10px;
		border-radius: 8px;
		color: rgba(255, 255, 255, 0.8);
		font-size: 12px;
	}

	.hk-design-preview__card em {
		justify-self: start;
		padding: 8px 14px;
		border-radius: 10px;
		color: #081005;
		font-size: 12px;
		font-style: normal;
		font-weight: 900;
	}

	.hk-publish {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 10px;
	}

	.hk-publish__option,
	.hk-publish__switch {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px;
		border: 1px solid var(--hk-border, #e2e8f0);
		border-radius: 12px;
		cursor: pointer;
	}

	.hk-publish__option.is-chosen {
		border-color: #8edb32;
		background: rgba(142, 219, 50, 0.08);
	}

	.hk-publish__option span,
	.hk-publish__switch span {
		display: grid;
		gap: 2px;
	}

	.hk-publish__option small,
	.hk-publish__switch small {
		font-size: 12px;
		opacity: 0.75;
	}

	.hk-publish__dates {
		margin-top: 14px;
	}

	.hk-publish__switch {
		justify-content: space-between;
		align-items: center;
		margin-top: 14px;
	}

	.hk-publish__priority {
		margin-top: 14px;
		max-width: 360px;
	}

	@media (max-width: 1000px) {
		.hk-design-editor {
			grid-template-columns: 1fr;
		}

		.hk-design-preview {
			position: static;
		}
	}
</style>
