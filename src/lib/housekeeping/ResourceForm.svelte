<script lang="ts">
	import { enhance } from '$app/forms';
	import { tick, type Snippet } from 'svelte';
	import Flash from './Flash.svelte';
	import Icon from './Icon.svelte';
	import PageHead from './PageHead.svelte';
	import DateTime24 from './DateTime24.svelte';
	import Panel from './Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';

	type Cell = string | number | boolean | null;

	interface Field {
		name: string;
		label: string;
		type: string;
		required?: boolean;
		/** Counted by the site itself: sent with the value it was shown with (see resources.ts). */
		counter?: boolean;
		max?: number;
		min?: number;
		help?: string;
		patternHint?: string;
		options: { value: string; label: string; color?: string }[] | null;
	}

	interface Props {
		data: { resource: { key: string; title: string; singular: string; section: string }; fields: Field[]; row: Record<string, Cell> | null; initial?: Record<string, Cell> | null; saved: boolean; copied?: boolean };
		form: { errors?: Record<string, string>; submitted?: Record<string, Cell> } | null;
		/** Optional live preview under the fields; gets the current values (checkboxes '1' or ''). */
		preview?: Snippet<[Record<string, string>]>;
	}

	let { data, form, preview }: Props = $props();
	const t = useTranslator();
	const base = $derived(`/housekeeping/${data.resource.section}/${data.resource.key}`);
	const errors = $derived(form?.errors ?? {});
	const value = (name: string): Cell => form?.submitted?.[name] ?? data.row?.[name] ?? data.initial?.[name] ?? null;
	/** <input type="datetime-local"> wants local "YYYY-MM-DDTHH:mm". */
	const local = (cell: Cell): string => {
		if (!cell) return '';
		const date = new Date(String(cell));
		if (Number.isNaN(date.getTime())) return String(cell);
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	};

	/** What the fields hold right now, for the preview: the saved values until something is typed. */
	let typed = $state<Record<string, string> | null>(null);
	const values = $derived(
		typed ??
			Object.fromEntries(data.fields.map((f) => [f.name, f.type === 'checkbox' ? (value(f.name) === 1 || value(f.name) === true ? '1' : '') : String(value(f.name) ?? '')]))
	);
	const read = async (event: Event) => {
		if (!preview) return;
		const element = event.currentTarget as HTMLFormElement;
		// After the update: fields such as the 24-hour date write their hidden value just after the input event.
		await tick();
		const formData = new FormData(element);
		typed = Object.fromEntries(data.fields.map((f) => [f.name, f.type === 'checkbox' ? (formData.has(f.name) ? '1' : '') : String(formData.get(f.name) ?? '')]));
	};
</script>

<PageHead title={`${data.row ? t()('Edit') : t()('Add')}: ${t()(data.resource.singular)}`}>
	{#snippet actions()}<a href={base} class="hk-btn"><Icon name="back" />{t()(data.resource.title)}</a>{/snippet}
</PageHead>
<Flash success={form ? null : data.copied ? t()('This is the copy: change what you need and save.') : data.saved ? t()('Saved.') : null} error={errors.form ?? null} />

<form method="POST" enctype="multipart/form-data" oninput={read} onchange={read} {@attach enhance(() => async ({ update }) => update({ reset: false }))}>
	<Panel title={t()(data.resource.singular).replace(/^./, (c) => c.toUpperCase())}>
		<div class="hk-form-grid hk-two max-w-4xl">
			{#each data.fields as f (f.name)}
				{#if f.type === 'checkbox'}
					<label class="hk-check-row hk-span">
						<input type="checkbox" name={f.name} checked={value(f.name) === 1 || value(f.name) === true} class="hk-check" />
						<span>{t()(f.label)}</span>
					</label>
				{:else}
					<label class={['hk-field', f.type === 'textarea' && 'hk-span']}>
						<span class="hk-label">{t()(f.label)}{#if f.required} <span class="hk-required">*</span>{/if}</span>
						{#if f.type === 'textarea'}
							<textarea name={f.name} rows="5" maxlength={f.max} required={f.required} class="hk-input" aria-invalid={errors[f.name] ? 'true' : undefined}>{value(f.name) ?? ''}</textarea>
						{:else if f.type === 'select'}
							<select name={f.name} required={f.required} class="hk-input" aria-invalid={errors[f.name] ? 'true' : undefined}>
								{#if !f.required}<option value="">–</option>{/if}
								{#each f.options ?? [] as option (option.value)}<option value={option.value} selected={String(value(f.name)) === option.value}>{option.label}</option>{/each}
							</select>
						{:else if f.type === 'datetime'}
							<DateTime24 name={f.name} value={local(value(f.name))} required={f.required} invalid={!!errors[f.name]} />
						{:else if f.type === 'image'}
							{const current = $derived(String(value(f.name) ?? ''))}
							{#if current}<img src={current} alt="" class="h-24 w-fit max-w-full rounded object-cover" />{/if}
							<input type="text" name={f.name} value={current} maxlength={f.max} placeholder="/storage/... {t()('or')} https://..." class="hk-input hk-mono" aria-invalid={errors[f.name] ? 'true' : undefined} />
							<input type="file" name={`${f.name}__upload`} accept="image/png,image/jpeg,image/gif,image/webp" class="hk-input" aria-label={t()('Upload a picture')} />
							<span class="hk-help">{t()('PNG, JPEG, GIF or WebP, at most 5 MB. An upload replaces the address.')}</span>
						{:else if f.type === 'color'}
							<input type="color" name={f.name} value={String(value(f.name) ?? '#327fa8')} class="hk-input" />
						{:else}
							<input type={f.type === 'number' ? 'number' : 'text'} name={f.name} value={value(f.name) ?? ''} maxlength={f.type === 'number' ? undefined : f.max} min={f.min} max={f.type === 'number' ? f.max : undefined} required={f.required} class="hk-input" aria-invalid={errors[f.name] ? 'true' : undefined} />
						{/if}
						{#if f.counter && data.row}<input type="hidden" name={`${f.name}__was`} value={form?.submitted?.[`${f.name}__was`] ?? data.row[f.name] ?? ''} />{/if}
						{#if f.help}<span class="hk-help">{t()(f.help)}</span>{/if}
						{#if errors[f.name]}<span class="hk-error">{t()(errors[f.name])}</span>{/if}
					</label>
				{/if}
			{/each}
		</div>
		{#if preview}
			<div class="hk-preview-block max-w-4xl">
				<p class="hk-label">{t()('Preview')}</p>
				{@render preview(values)}
			</div>
		{/if}
		{#snippet footer()}
			<a href={base} class="hk-btn">{t()('Cancel')}</a>
			<button class="hk-btn hk-btn-primary">{t()('Save')}</button>
		{/snippet}
	</Panel>
</form>
