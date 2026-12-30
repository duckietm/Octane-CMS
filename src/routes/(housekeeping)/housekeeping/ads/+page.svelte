<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
	let copied = $state<string | null>(null);
	const absolute = (file: string) => new URL(`${data.url}${file}`, location.href).href;
	const copy = async (file: string) => {
		try {
			await navigator.clipboard.writeText(absolute(file));
			copied = file;
			setTimeout(() => (copied = copied === file ? null : copied), 1500);
		} catch {}
	};
</script>

<PageHead title={t()('Room ads')} subtitle={t()('Pictures for room ads and billboards. Copy a picture\'s address into the ad furni in the hotel.')} />
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#if !data.folder}
	<div class="hk-alert hk-alert-info"><Icon name="info" />{t()('Set ROOM_ADS_DIR in .env to the folder the ads_picture_path setting serves, to upload pictures here.')}</div>
{:else}
	<Panel title={t()('Upload a picture')} subtitle={t()('PNG, GIF or JPEG, at most 2 MB and 2048 x 2048 pixels.')}>
		<form method="POST" action="?/upload" enctype="multipart/form-data" {@attach enhance()} class="hk-form-grid">
			<div class="hk-field">
				<label class="hk-label" for="ad-image">{t()('Picture')}</label>
				<input id="ad-image" name="image" type="file" accept="image/png,image/gif,image/jpeg" required class="hk-input" />
			</div>
			<div class="hk-field">
				<label class="hk-label" for="ad-name">{t()('File name (optional)')}</label>
				<input id="ad-name" name="name" maxlength="60" pattern="[A-Za-z0-9_\-]+" placeholder="summer_billboard" class="hk-input hk-mono" />
				<p class="hk-help">{t()('Letters, digits, - and _; the extension is added. Empty: a random name.')}</p>
			</div>
			<div class="hk-span flex items-center gap-4">
				<label class="hk-check-row"><input type="checkbox" name="replace" class="hk-check" />{t()('Replace a picture with the same name')}</label>
				<button class="hk-btn hk-btn-primary ml-auto">{t()('Upload')}</button>
			</div>
		</form>
	</Panel>

	<Panel title={`${t()('Pictures')} (${data.ads.length})`}>
		{#if data.ads.length === 0}
			<Empty text={t()('No pictures yet.')} />
		{:else}
			<div class="hk-photo-grid">
				{#each data.ads as ad (ad.file)}
					<figure class="hk-photo">
						<img src={`${data.url}${ad.file}`} alt={ad.file} loading="lazy" style="image-rendering: pixelated; object-fit: contain" />
						<figcaption class="flex flex-col gap-2 p-2">
							<span class="hk-mono truncate text-xs" title={ad.file}>{ad.file}</span>
							<span class="hk-muted text-xs">{size(ad.size)} · {formatDay(new Date(ad.at), data.locale)}</span>
							<div class="flex gap-1">
								<button type="button" class="hk-btn hk-btn-sm flex-1" onclick={() => copy(ad.file)}>{copied === ad.file ? t()('Copied') : t()('Copy address')}</button>
								<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this picture?'))) cancel(); })}>
									<input type="hidden" name="file" value={ad.file} />
									<button class="hk-btn hk-btn-sm hk-btn-ghost hk-icon-btn" aria-label={t()('Delete')}><Icon name="trash" /></button>
								</form>
							</div>
						</figcaption>
					</figure>
				{/each}
			</div>
		{/if}
	</Panel>
{/if}
