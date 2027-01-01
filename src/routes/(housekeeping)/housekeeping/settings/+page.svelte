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
	let filter = $state('');
	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	const matches = (key: string, text: string | null) => !filter || key.includes(filter.toLowerCase()) || (text ?? '').toLowerCase().includes(filter.toLowerCase());
	/** Settings shown in groups, by key; anything not listed (a hotel's own setting) goes under Other. */
	const GROUPS: [title: string, test: RegExp][] = [
		['General', /^(hotel_name|hotel_home_room|start_motto|start_credits|start_duckets|start_diamonds|start_look|discord_|google_adsense_|enable_caching|cache_timer)/],
		['Look', /^(cms_|avatar_imager|badges_path|furniture_icons_path|group_badge_url|group_badges_path|room_thumbnail_url|fansites|date_format|time_format)/],
		['Registration and accounts', /^(disable_registration|requires_beta_code|max_accounts_per_ip|username_regex|google_recaptcha|cloudflare_turnstile|referral|force_staff_2fa)/],
		['Maintenance', /^(maintenance_|min_maintenance)/],
		['Client and RCON', /^(nitro_path|rcon_|radio_)/],
		['Community', /^(min_staff_rank|leaderboard_|min_rank_to_see|max_comment|website_wordfilter|max_user_tags)/],
		['Economy', /^(drawbadge_)/]
	];
	const groupOf = (key: string) => GROUPS.find(([, test]) => test.test(key))?.[0] ?? 'Other';
	const grouped = $derived(
		[...GROUPS.map(([title]) => title), 'Other']
			.map((title) => ({ title, settings: data.settings.filter((setting) => groupOf(setting.key) === title) }))
			.filter((group) => group.settings.length > 0)
	);
	/** Keeps what was typed; when something is refused, shows the first refused field (or the message at the top of a long page). */
	const keep = () => async ({ update, result }: { update: (options?: { reset?: boolean }) => Promise<void>; result: { type: string } }) => {
		await update({ reset: false });
		if (result.type !== 'failure') return;
		const field = document.querySelector<HTMLElement>('[aria-invalid="true"]');
		(field ?? document.querySelector<HTMLElement>('.hk-alert-error'))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
		field?.focus({ preventScroll: true });
	};
</script>

<PageHead title={t()('Website settings')} subtitle={t()('Hotel name, images, registration, maintenance and the permissions of each rank.')}>
	{#snippet actions()}
		<label class="hk-search"><Icon name="search" /><input bind:value={filter} placeholder={t()('Search settings')} aria-label={t()('Search settings')} class="hk-input" /></label>
	{/snippet}
</PageHead>

<form method="POST" action="?/settings" {@attach enhance(keep)}>
	<Flash success={form?.action === 'settings' && 'success' in form ? form.success : null} error={form?.action === 'settings' && Object.keys(errors).length ? `${t()('Nothing was saved. Fix these settings and save again:')} ${Object.entries(errors).map(([key, reason]) => `${key}: ${reason}`).join(' · ')}` : null} />
	<Panel title={t()('Settings')} flush>
		{#each grouped as group (group.title)}
			<p class={['hk-settings-group', !group.settings.some((setting) => matches(setting.key, setting.comment)) && 'hidden']}>{t()(group.title)}</p>
			{#each group.settings as setting (setting.key)}
				<div class={['hk-settings-row', !matches(setting.key, setting.comment) && 'hidden']}>
					<label for={`s-${setting.key}`}><span class="hk-settings-key">{setting.key}</span><span class="hk-help block">{setting.comment}</span>{#if setting.emulator}<span class="hk-help block">{t()('Shared with the emulator: :key in emulator_settings.', { key: setting.emulator })}</span>{/if}</label>
					<div>
						{#if setting.flag}
							<input type="hidden" name="flags" value={setting.key} />
							<label class="hk-check-row"><input id={`s-${setting.key}`} type="checkbox" name={`setting:${setting.key}`} value="1" checked={setting.value === '1'} class="hk-check" aria-invalid={errors[setting.key] ? 'true' : undefined} />{t()('On')}</label>
						{:else if setting.choices}
							<select id={`s-${setting.key}`} name={`setting:${setting.key}`} class="hk-input" aria-invalid={errors[setting.key] ? 'true' : undefined}>
								{#each setting.choices as choice (choice.value)}<option value={choice.value} selected={setting.value === choice.value}>{t()(choice.label)}</option>{/each}
							</select>
						{:else if setting.secret}
							<!-- Not type="password": Chrome takes a form with password fields for a login and fills in the staff member's own
							username and password there (refused as keys). The text is hidden with CSS instead. -->
							<input id={`s-${setting.key}`} type="text" name={`setting:${setting.key}`} value="" autocomplete="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" placeholder={setting.saved ? t()('Saved. Leave empty to keep it.') : t()('Not set')} class="hk-input hk-mono hk-secret" aria-invalid={errors[setting.key] ? 'true' : undefined} />
							{#if setting.saved}<label class="hk-check-row mt-1"><input type="checkbox" name="clear" value={setting.key} class="hk-check" />{t()('Remove the saved key')}</label>{/if}
						{:else if setting.multiline}
							<textarea id={`s-${setting.key}`} name={`setting:${setting.key}`} value={setting.value} rows="5" class="hk-input hk-mono" aria-invalid={errors[setting.key] ? 'true' : undefined}></textarea>
						{:else}
							<input id={`s-${setting.key}`} name={`setting:${setting.key}`} value={setting.value} class="hk-input hk-mono" aria-invalid={errors[setting.key] ? 'true' : undefined} />
						{/if}
						{#if errors[setting.key]}<p class="hk-error">{errors[setting.key]}</p>{/if}
					</div>
				</div>
			{/each}
		{/each}
		{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save settings')}</button>{/snippet}
	</Panel>
</form>

<form method="POST" action="?/permissions" {@attach enhance(keep)}>
	<Flash success={form?.action === 'permissions' && 'success' in form ? form.success : null} />
	<Panel title={t()('Website permissions')} subtitle={t()('The lowest rank that has each permission.')} flush>
		{#each data.permissions as permission (permission.permission)}
			<div class={['hk-settings-row', !matches(permission.permission, permission.description) && 'hidden']}>
				<label for={`p-${permission.permission}`}><span class="hk-settings-key">{permission.permission}</span><span class="hk-help block">{permission.description}</span></label>
				<div>
					<input id={`p-${permission.permission}`} name={`permission:${permission.permission}`} value={permission.min_rank ?? ''} inputmode="numeric" class="hk-input max-w-32" aria-invalid={errors[permission.permission] ? 'true' : undefined} />
					{#if errors[permission.permission]}<p class="hk-error">{errors[permission.permission]}</p>{/if}
				</div>
			</div>
		{/each}
		{#snippet footer()}<button class="hk-btn hk-btn-primary">{t()('Save permissions')}</button>{/snippet}
	</Panel>
</form>

<style>
	/* A secret key shows as dots without being a password field (see above). */
	.hk-secret {
		-webkit-text-security: disc;
	}
</style>
