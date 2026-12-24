<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** The hotel's badges: find, upload (GIF as is; PNG / JPEG are sent as pixels and written as GIF), name. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	let message = $state<{ text: string; error: boolean } | null>(null);
	let busy = $state(false);
	let preview = $state<string | null>(null);
	let fileInput: HTMLInputElement | undefined = $state();
	let version = $state(Date.now());

	const pick = () => {
		const file = fileInput?.files?.[0];
		if (preview) URL.revokeObjectURL(preview);
		preview = file ? URL.createObjectURL(file) : null;
	};

	const pixelsOf = (file: File) =>
		new Promise<{ pixels: string; width: number; height: number }>((done, failed) => {
			const url = URL.createObjectURL(file);
			const image = new Image();
			image.onload = () => {
				URL.revokeObjectURL(url);
				if (image.naturalWidth > 200 || image.naturalHeight > 200) return failed(new Error('size'));
				const canvas = document.createElement('canvas');
				canvas.width = image.naturalWidth;
				canvas.height = image.naturalHeight;
				const context = canvas.getContext('2d')!;
				context.drawImage(image, 0, 0);
				let binary = '';
				for (const value of context.getImageData(0, 0, canvas.width, canvas.height).data) binary += String.fromCharCode(value);
				done({ pixels: btoa(binary), width: canvas.width, height: canvas.height });
			};
			image.onerror = () => failed(new Error('image'));
			image.src = url;
		});

	const upload = async (event: SubmitEvent) => {
		event.preventDefault();
		const formElement = event.currentTarget as HTMLFormElement;
		const file = fileInput?.files?.[0];
		if (!file) return;
		busy = true;
		message = null;
		try {
			const body = new FormData(formElement);
			body.delete('picture');
			if (file.type === 'image/gif') body.set('gif', file);
			else {
				const { pixels, width, height } = await pixelsOf(file);
				body.set('pixels', pixels);
				body.set('width', String(width));
				body.set('height', String(height));
			}
			const result = deserialize(await (await fetch('?/upload', { method: 'POST', body, headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } })).text());
			if (result.type === 'success') {
				message = { text: String(result.data?.success ?? ''), error: false };
				formElement.reset();
				preview = null;
				version = Date.now();
				await invalidateAll();
			} else message = { text: String(result.type === 'failure' ? result.data?.error : t()('Something went wrong')), error: true };
		} catch (problem) {
			message = { text: (problem as Error).message === 'size' ? t()('Badges are GIF, PNG or JPEG pictures of at most 200 x 200 pixels.') : t()('Something went wrong'), error: true };
		} finally {
			busy = false;
		}
	};
</script>

<PageHead title={t()('Badges')} subtitle={t()('The hotel badges: upload one, give it a name and description.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Badges')}>
			<a href="/housekeeping/badges" class="hk-tab">{t()('Drawn badges')}</a>
			<a href="/housekeeping/badges/hotel" class="hk-tab" aria-current="page">{t()('Hotel badges')}</a>
		</nav>
	{/snippet}
</PageHead>

{#if !data.folder}<div class="hk-alert hk-alert-error"><Icon name="alert" /><span>{t()('Set DRAWN_BADGES_DIR (the folder of the badge images) in the .env file to upload and list badges.')}</span></div>{/if}
{#if !data.texts}<div class="hk-alert hk-alert-info"><Icon name="info" /><span>{t()('Set NITRO_EXTERNAL_TEXTS_FILE in the .env file to give badges a name and description.')}</span></div>{/if}
{#if message}<Flash success={message.error ? null : message.text} error={message.error ? message.text : null} />{:else}<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />{/if}

<div class="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:items-start">
	<form onsubmit={upload}>
		<Panel title={t()('Upload a badge')}>
			<div class="hk-form-grid">
				<label class="hk-field"><span class="hk-label">{t()('Badge code')} <span class="hk-required">*</span></span><input name="code" required maxlength="32" pattern="[A-Za-z0-9_\-]+" class="hk-input hk-mono" placeholder="EVT01" /><span class="hk-help">{t()('Letters, digits, - and _; the file becomes CODE.gif.')}</span></label>
				<label class="hk-field">
					<span class="hk-label">{t()('Picture')} <span class="hk-required">*</span></span>
					<input bind:this={fileInput} name="picture" type="file" required accept="image/gif,image/png,image/jpeg" class="hk-input" onchange={pick} />
					<span class="hk-help">{t()('GIF (animated too), PNG or JPEG, at most 200 x 200; usually 40 x 40.')}</span>
				</label>
				{#if preview}<div class="hk-logo-stage is-check is-small"><img src={preview} alt="" class="[image-rendering:pixelated]" /></div>{/if}
				<label class="hk-field"><span class="hk-label">{t()('Name')}</span><input name="name" maxlength="100" class="hk-input" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Description')}</span><input name="description" maxlength="255" class="hk-input" /></label>
				<label class="hk-check-row"><input type="checkbox" name="replace" class="hk-check" />{t()('Replace a badge with this code')}</label>
			</div>
			{#snippet footer()}<button class="hk-btn hk-btn-primary" disabled={busy || !data.folder}>{busy ? t()('Uploading...') : t()('Upload')}</button>{/snippet}
		</Panel>
	</form>

	<div class="xl:col-span-2">
		<Panel title={t()('Hotel badges')} subtitle={data.folder ? t()(':n badges found', { n: data.total }) : ''} flush>
			{#snippet actions()}
				<form method="GET" class="hk-toolbar" role="search">
					<label class="hk-search"><Icon name="search" /><input name="q" value={data.search} placeholder={t()('Code or name')} aria-label={t()('Search')} class="hk-input" /></label>
					<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
				</form>
			{/snippet}
			{#if data.badges.length === 0}
				<Empty text={t()('No badges found.')} />
			{:else}
				{#each data.badges as badge (badge.code)}
					<form method="POST" action="?/texts" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="hk-settings-row">
						<div class="flex items-center gap-3">
							<span class="hk-badge-image"><img src={`${data.site.badgesPath}${badge.code}.gif?v=${version}`} alt="" loading="lazy" /></span>
							<span class="hk-settings-key break-all">{badge.code}</span>
						</div>
						<div class="flex flex-wrap items-center gap-2">
							<input type="hidden" name="code" value={badge.code} />
							<input name="name" value={badge.name} maxlength="100" placeholder={t()('Name')} aria-label={t()('Name')} class="hk-input min-w-40 flex-1" disabled={!data.texts} />
							<input name="description" value={badge.description} maxlength="255" placeholder={t()('Description')} aria-label={t()('Description')} class="hk-input min-w-52 flex-[2]" disabled={!data.texts} />
							<button class="hk-btn hk-btn-sm" disabled={!data.texts}>{t()('Save')}</button>
						</div>
					</form>
				{/each}
				{#if data.total > data.badges.length}<p class="hk-help px-5 py-3">{t()('Showing 60 of :n; search to find a badge.', { n: data.total })}</p>{/if}
			{/if}
		</Panel>
	</div>
</div>
