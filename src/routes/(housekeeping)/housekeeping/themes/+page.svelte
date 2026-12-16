<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** Theme settings: per theme the pictures, colours and texts its theme.json lets a hotel change. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	/** What a picture setting shows as preview: the value, else the default. */
	const preview = (value: string, fallback: string) => value || fallback;
</script>

<PageHead title={t()('Theme settings')} subtitle={t()('The pictures and colours of each theme. A theme is picked with THEME in .env (a new build).')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Theme')}>
			{#each data.themes as theme (theme.name)}
				<a href={`?theme=${encodeURIComponent(theme.name)}`} class="hk-tab" aria-current={data.theme?.name === theme.name ? 'page' : undefined}
					>{theme.name}{#if theme.name === data.active}&nbsp;★{/if}</a
				>
			{/each}
		</nav>
	{/snippet}
</PageHead>

<Panel title={t()('Site designs')}>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<p class="hk-help">{t()('Seasons and events a theme can wear: colours, background, logo and when they apply.')}</p>
		<a href="/housekeeping/themes/designs" class="hk-btn hk-btn-primary">{t()('Manage designs')}</a>
	</div>
</Panel>

<form method="POST" action="?/seasons" use:enhance={keep}>
	<Panel title={t()('Seasons')} subtitle={t()('For the whole website, in every theme (a new one too), whichever is in use.')}>
		<Flash success={form && 'seasonsSaved' in form ? form.seasonsSaved : null} />
		<div class="hk-settings-row">
			<label for="season-xmas">
				<span class="hk-settings-key">{t()('X-Mas')}</span>
				<span class="hk-help block">{t()('Christmas on the website (not in the game or the housekeeping), with the parts below that are on.')}</span>
			</label>
			<label class="hk-check-row"><input id="season-xmas" type="checkbox" name="xmas" value="1" checked={data.seasons.xmas} class="hk-check" />{t()('On')}</label>
		</div>
		<div class="hk-settings-row">
			<label for="season-snow">
				<span class="hk-settings-key">{t()('Snow')}</span>
				<span class="hk-help block">{t()('Snow falls over the pages. Visitors can stop it with the snowflake button in the corner; it does not fall for those who asked their device for less motion.')}</span>
			</label>
			<label class="hk-check-row"><input id="season-snow" type="checkbox" name="snow" value="1" checked={data.seasons.snow} class="hk-check" />{t()('On')}</label>
		</div>
		<div class="hk-settings-row">
			<label for="season-lights">
				<span class="hk-settings-key">{t()('Christmas lights')}</span>
				<span class="hk-help block">{t()('A string of twinkling lights along the top of every page, over the header of any theme. They glow without twinkling for those who asked their device for less motion.')}</span>
			</label>
			<label class="hk-check-row"><input id="season-lights" type="checkbox" name="lights" value="1" checked={data.seasons.lights} class="hk-check" />{t()('On')}</label>
		</div>
		<div class="hk-settings-row">
			<label for="season-hat">
				<span class="hk-settings-key">{t()('Santa hat on the logo')}</span>
				<span class="hk-help block">{t()("A Santa hat on the hotel's logo, in any theme that shows the logo as a picture (the site logo, a theme's own or a site design's).")}</span>
			</label>
			<label class="hk-check-row"><input id="season-hat" type="checkbox" name="hat" value="1" checked={data.seasons.hat} class="hk-check" />{t()('On')}</label>
		</div>
		<div class="hk-settings-row">
			<label for="season-presents">
				<span class="hk-settings-key">{t()('Presents, snowman, tree and reindeer')}</span>
				<span class="hk-help block">{t()('A pile of wrapped presents, a snowman, a Christmas tree and a reindeer in the bottom corner of the window, under the snow. They show once a visitor has answered the cookie banner, so they never cover it.')}</span>
			</label>
			<label class="hk-check-row"><input id="season-presents" type="checkbox" name="presents" value="1" checked={data.seasons.presents} class="hk-check" />{t()('On')}</label>
		</div>
		{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save seasons')}</button>{/snippet}
	</Panel>
</form>

{#if data.theme}
	<form method="POST" action="?/save" enctype="multipart/form-data" use:enhance={keep}>
		<input type="hidden" name="theme" value={data.theme.name} />
		<Flash success={form && 'success' in form ? form.success : null} error={Object.keys(errors).length ? t()('Some values were not saved; see below.') : null} />
		<Panel
			title={data.theme.name === data.active ? `${data.theme.name} (${t()('in use')})` : data.theme.name}
			subtitle={data.theme.description}
			flush
		>
			{#if !data.theme.settings.length}
				<p class="hk-help p-4">{t()('This theme has no settings.')}</p>
			{/if}
			{#each data.theme.settings as setting (setting.key)}
				{@const value = data.theme.values[setting.key] ?? ''}
				<div class="hk-settings-row">
					<label for={`v-${setting.key}`}>
						<span class="hk-settings-key">{t()(setting.label)}</span>
						{#if setting.help}<span class="hk-help block">{t()(setting.help)}</span>{/if}
						{#if setting.default}<span class="hk-help block">{t()('Default')}: <span class="hk-mono">{setting.default}</span></span>{/if}
					</label>
					<div class="flex flex-col gap-2">
						{#if setting.type === 'toggle'}
							<label class="hk-check-row"><input id={`v-${setting.key}`} type="checkbox" name={`value:${setting.key}`} value="1" checked={(value || setting.default) === '1'} class="hk-check" />{t()('On')}</label>
						{:else if setting.type === 'image'}
							{#if preview(value, setting.default)}
								<img src={preview(value, setting.default)} alt="" class="max-h-28 w-fit max-w-full rounded border border-gray-300 bg-[repeating-conic-gradient(#ddd_0_25%,#fff_0_50%)] bg-[length:16px_16px] object-contain" />
							{/if}
							<input id={`v-${setting.key}`} name={`value:${setting.key}`} {value} placeholder={setting.default || t()('Default')} class="hk-input hk-mono" aria-invalid={errors[setting.key] ? 'true' : undefined} />
							<input type="file" name={`upload:${setting.key}`} accept="image/png,image/jpeg,image/gif,image/webp" class="hk-input" aria-label={t()('Upload a picture')} />
						{:else if setting.type === 'color'}
							<div class="flex items-center gap-2">
								<input type="color" value={value || setting.default || '#000000'} oninput={(event) => ((document.getElementById(`v-${setting.key}`) as HTMLInputElement).value = event.currentTarget.value)} aria-label={t()(setting.label)} />
								<input id={`v-${setting.key}`} name={`value:${setting.key}`} {value} placeholder={setting.default} class="hk-input hk-mono max-w-40" aria-invalid={errors[setting.key] ? 'true' : undefined} />
							</div>
						{:else}
							<input id={`v-${setting.key}`} name={`value:${setting.key}`} {value} placeholder={setting.default} class="hk-input" aria-invalid={errors[setting.key] ? 'true' : undefined} />
						{/if}
						{#if value && setting.type !== 'toggle'}<label class="hk-check-row"><input type="checkbox" name={`reset:${setting.key}`} class="hk-check" />{t()('Use the default again')}</label>{/if}
						{#if errors[setting.key]}<p class="hk-error">{errors[setting.key]}</p>{/if}
					</div>
				</div>
			{/each}
			{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save settings')}</button>{/snippet}
		</Panel>
	</form>
{/if}
