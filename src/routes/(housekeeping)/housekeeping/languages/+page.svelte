<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** Which languages visitors may pick from the language menu, and the one they get when nothing else decides. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });

	// The form's own state, so the default can only be a ticked language.
	let offered = $state<string[]>([]);
	let chosen = $state('');
	$effect.pre(() => {
		offered = data.languages.filter((l) => l.offered).map((l) => l.code);
		chosen = data.default;
	});
	const toggle = (code: string, on: boolean) => {
		offered = on ? [...offered, code] : offered.filter((c) => c !== code);
		if (!offered.includes(chosen)) chosen = offered[0] ?? '';
	};
</script>

<PageHead title={t()('Languages')} subtitle={t()('Which languages visitors may pick, and the one they get when neither their choice nor their browser names one of those.')} />

<form method="POST" {@attach enhance(keep)}>
	<Panel title={t()('Languages')} subtitle={t()('A visitor gets the language they picked, else the first one their browser asks for, else the default. Until you save, every language is offered and the default is APP_LOCALE (:locale).', { locale: data.appLocale })} flush>
		<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Language')}</th><th>{t()('Offered')}</th><th>{t()('Default')}</th></tr></thead>
				<tbody>
					{#each data.languages as language (language.code)}
						<tr>
							<td><span class="font-semibold">{language.name}</span> <span class="hk-muted text-xs">{language.code}</span></td>
							<td>
								<label class="hk-check-row"
									><input type="checkbox" name="offered" value={language.code} class="hk-check" checked={offered.includes(language.code)} onchange={(e) => toggle(language.code, e.currentTarget.checked)} />{t()('Offered')}</label
								>
							</td>
							<td>
								<label class="hk-check-row"
									><input type="radio" name="default" value={language.code} class="hk-check" bind:group={chosen} disabled={!offered.includes(language.code)} />{t()('Default')}</label
								>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#snippet footer()}<button class="hk-btn hk-btn-primary" disabled={offered.length === 0}>{t()('Save languages')}</button>{/snippet}
	</Panel>
</form>
