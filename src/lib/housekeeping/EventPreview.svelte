<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import { EVENT_CATEGORIES } from '#lib/events.ts';

	/** An event as the website's event calendar lists it: the date block, the picture, kind, title, when and who, and "Enter room". */
	let { values }: { values: Record<string, string> } = $props();
	const t = useTranslator();
	const kind = $derived(EVENT_CATEGORIES[values.category || Object.keys(EVENT_CATEGORIES)[0]] ?? { label: values.category, icon: '•', color: '#8edb32' });
	const start = $derived(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(values.starts_at ?? '') ? new Date(values.starts_at) : null);
	const clock = (value: string) => value?.slice(11, 16) ?? '';
	const format = (options: Intl.DateTimeFormatOptions) => (start ? new Intl.DateTimeFormat('en-GB', options).format(start) : '');
</script>

<div class="hk-event-preview" style:--hk-kind={kind.color}>
	<span class="hk-event-preview-date">
		<b>{start ? format({ day: 'numeric' }) : '?'}</b>
		<small>{format({ month: 'short' })}</small>
	</span>
	{#if values.image}<img src={values.image} alt="" class="hk-event-preview-img" />{/if}
	<span class="hk-event-preview-text">
		<small class="hk-event-preview-kind">{kind.icon} {t()(kind.label)}</small>
		<b>{values.title || '…'}</b>
		<small>
			{#if start}{format({ weekday: 'long' })} · {clock(values.starts_at)}{#if values.ends_at}{' – '}{clock(values.ends_at)}{/if}{:else}{t()('Choose when it starts.')}{/if}{#if values.host}{' · '}{t()('Hosted by :name', { name: values.host })}{/if}
		</small>
		{#if values.description}<span class="hk-event-preview-desc">{values.description}</span>{/if}
	</span>
	{#if values.room_id}<span class="hk-event-preview-btn">{t()('Enter room')}</span>{/if}
	{#if values.published !== '1'}<span class="hk-badge hk-no hk-event-preview-draft">{t()('Not published')}</span>{/if}
</div>
