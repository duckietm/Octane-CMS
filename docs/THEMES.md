# Themes

Everything you see lives in `themes/<name>/`. Everything the site *does* (database, logins, permissions, forms)
lives in `src/` and is shared by every theme. A theme therefore only changes looks, and cannot break or bypass
the site's rules.

The default theme is **habbo-template**: a classic hotel front page (sticky top bar with a join / enter-hotel
button, a hero with the hotel picture and a login panel with the social sign-ins, a navigation strip, the latest
news as one featured article and six more, info boxes, footer). It holds its own `Layout.svelte`, `pages/Home.svelte`,
`components/HeroLogin.svelte`, `components/NavIcon.svelte` and `theme.css`; every other page comes from Atom-Theme
and is shown on a light background. Its colours are CSS variables (`--hb-*` in its `theme.css`).

**simple-theme** (`THEME=simple-theme`) is the Octane client's own login screen as the site's front page, so the
client can drop its built-in one: the reception picture, the draggable "Language", "Hotel News" (the latest
articles), "What's your Habbo called?" and "First time here?" windows, and the client's "Habbo Details" (register),
"Reset password" and "Choose a new password" dialogs on `/register`, `/forgot-password` and `/reset-password/...`.
Logged-in visitors and every other page get Atom-Theme. Its `reception.css` is taken from the client's own styles
(fonts, window frames, buttons, checkboxes); generic rules are limited to `.octane-login-view`, so they never touch
the rest of the site. The reception pictures come from the client's `reception/` folder; the website setting
`reception_images_path` (default `/c_images/reception/`) says where. Differences with the client: no "Remember me"
(a site session already lasts), and registering has two steps (the site's preset looks, no starter rooms) with the
terms checkbox on the second.

**habbo-origins** (`THEME=habbo-origins`) is a classic hotel website in the style of the Origins pages: the logo
and the login on top, a left column with the Check-in button and a box for new visitors (or the player with their
wallet), tabs above the page, content blocks with pictures, a highlighted block, "<hotel> Today" with the latest
articles, and a banner column on the right. Every page sits in this frame (Atom-Theme's pages in its content area).
Its pictures (logo, check-in, banners, the six front page pictures) and its colours are Theme settings. It uses the
hotel's own name, logo and articles, and ships no pictures or texts of Habbo's own Origins site.

**Atom-Theme** (the AtomCMS atom look) is the base every theme builds on: a theme only contains the files it
changes, and every file it leaves out comes from Atom-Theme. So a new theme can start as a single CSS file. Build
with `THEME=Atom-Theme` to use the atom look itself.

## Theme settings

A theme can let the hotel change its pictures, colours and texts in the housekeeping (System → Theme settings,
for those with `housekeeping_settings`), without a new build. It lists them in its `theme.json`:

```json
"settings": [
	{ "key": "hero_image", "label": "Hotel picture", "type": "image", "default": "/themes/my-theme/hero.png", "help": "Shown on the front page." },
	{ "key": "top_bar", "label": "Top bar colour", "type": "color", "default": "#0b2c40" }
]
```

`type` is `image` (a path on the site or an http(s) address, or a picture uploaded in the housekeeping), `color`
(`#rrggbb`) or `text`. Pages read the values as `data.themeSettings['<theme>'].<key>`: the hotel's value, or the
default when none was set. They are stored in website_settings as `theme:<theme>:<key>`. Atom-Theme (header image,
page backgrounds), habbo-template (hotel picture, colours), simple-theme (the reception pictures and colour) and
habbo-origins (logo, banners, front page pictures, colours) have settings; the theme in use is marked with ★.

## Make a theme

```sh
npm run theme:new -- My-Theme
```

This creates:

```
themes/My-Theme/
  theme.json   name, description, author
  theme.css    @import "../Atom-Theme/theme.css"; then your own styles
```

Build the site with it (themes are built in, so switching means building again):

```sh
THEME=My-Theme npm run build      # or put THEME=My-Theme in .env
```

## Change more than colours

Copy the files you want to change from Atom-Theme, either by hand or when creating the theme:

```sh
npm run theme:new -- My-Theme --copy Layout.svelte pages/Home.svelte components/ArticleCard.svelte
```

Then edit the copies. Files you never copy keep following Atom-Theme, including its future updates.

| File | What it is |
|---|---|
| `theme.css` | all styles (Tailwind 4; `@import "tailwindcss"` comes with Atom-Theme's file) |
| `Layout.svelte` | the frame of every page: top bar, header, navigation, footer |
| `pages/*.svelte` | one file per page (`Home`, `Register`, `ForgotPassword`, `ResetPassword`, `Banned`, `Maintenance`, `TwoFactorChallenge`, `TwoFactorSettings`, `Me`, `SettingsAccount`, `SettingsPassword`, `SettingsSessionLogs`, `Game`, `Articles`, `Article`, `Staff`, `Teams`, `Photos`, `Leaderboard`, `Rules`, `Applications`, `Apply`, `RareValues`, `RareValue`, `HelpCenter`, `TicketForm`, `Ticket`, `Tickets`, `Shop`, ...); `Maintenance` and `Game` are full screen, without `Layout.svelte`. `Game` is plain HTML (no Svelte in the browser): its buttons run on `/octane/client-overlay.js`, `client-pay.js` and `client-battlepass.js`, which read the `data-*` attributes, so keep those |
| `components/*.svelte` | pieces the pages share (`ArticleCard`, `ContentCard`, `GroupList`, `Pagination`, `Notice`, `SettingsMenu`, `LoginForm`, `Modal`, `form/Input`, ...) |

Inside a theme, import other theme files with `#theme/...` (for example
`import Input from '#theme/components/form/Input.svelte'`), never with a relative path into Atom-Theme: `#theme/`
picks your copy when you have one and Atom-Theme's otherwise.

## What a page gets

Each page receives `data` (and `form` after a form was sent), typed in `src/lib/theme.ts`, for example
`HomeData`, `RegisterData` / `RegisterForm`. Every page also has the layout data: `data.user`, `data.wallet`,
`data.site` (hotel name, logo, header, imager), `data.online`, `data.locale`, `data.locales`.

Texts go through the translator, so they follow the visitor's language:

```svelte
<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	const t = useTranslator();
</script>

<h1>{t()('Latest news')}</h1>
<p>{t()(':online users online', { online: data.online })}</p>
```

Forms post to the same addresses as in Atom-Theme (`/login`, `/register`, ...) with the same field names; keep
those, and the site's checks do the rest.

## Images

`/assets/...` is AtomCMS' `public/assets` folder (badges, flags, icons). Put a theme's own images in
`themes/<name>/static/` and use them as `/themes/<name>/...`: when the dev server or a build starts, they are copied
to `static/themes/<name>/` (not in git; change the files in the theme folder).

## CSS copied from elsewhere

A theme can bring CSS taken from somewhere else, such as simple-theme's `reception.css` from the Octane client.
Such a file often has rules for windows that never show on the website. Leave those out with

```sh
npm run theme:prune-css -- simple-theme reception.css             # writes the smaller file
npm run theme:prune-css -- simple-theme reception.css --dry-run   # only tells how much would go
```

A rule stays when every class it needs is written somewhere in the theme, Atom-Theme or `src/`. A class put together
in code (`"login-" + name`) only counts when the whole name is written somewhere, so check the pages that use the
file before you ship it. Run it again after copying in a new version.

## Scripts and the Content Security Policy

Every page is sent with a Content Security Policy (set in `vite.config.ts`). For a theme this means:

- Scripts run only from files on this site. An inline `<script>…</script>` in a page, or an `onclick="…"`
  written as text, is blocked by the browser. Svelte's own code and event handlers (`onclick={…}`) work as usual;
  a script of your own goes in a file under `static/octane/` and is loaded with `<script src="/octane/…">`.
- Pictures, videos and frames may come from any `https` address.
- Fonts and style sheets come from this site: put font files in the theme folder instead of linking a font service.
- A script from another site (a chat widget, statistics) needs its address added to `script-src` in
  `vite.config.ts`, followed by a new build.

## A theme in one folder

Everything a theme brings lives in `themes/<name>/`, so a theme can be kept private or left out: without its folder
it is not in the build, not in the housekeeping (Theme settings, Designs) and not on the site.

| In the theme folder | What it is |
| --- | --- |
| `theme.json` → `settings` | its settings in the housekeeping (image, color, text, toggle) |
| `theme.json` → `designs` | starter designs (seasons, events), added once, switched off, when the theme is first here |
| `static/` | its pictures, served as `/themes/<name>/...` |
| `lang/<locale>.json` | texts only this theme uses (merged over `src/lib/server/i18n/lang/`) |

The `changelog` toggle switches /changelog on or off for the theme.

The `help_articles` toggle turns /help-center into a knowledge base: sections of help articles in every language
(housekeeping: Community → Help articles), a search, Submit a request and My requests (/help-center/requests). A new
hotel starts with 64 starter articles in 11 sections, in all 12 languages (`src/lib/server/help/starter/<locale>.json`),
whose links go to this website's own pages. habbo-origins has it on by default and shows the help center in the look of
the Origins help site (its own header and footer, `components/help/`); other themes get Atom-Theme's pages.
