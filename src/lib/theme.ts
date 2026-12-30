/**
 * What the theme files get. A theme (themes/<name>/) only renders: the data below comes from the routes in
 * src/routes, which keep every database query, permission check and form handler. Change a theme freely, and the
 * site's behaviour stays the same.
 */
import type { load as layoutLoad } from '../routes/+layout.server';
import type { load as homeLoad } from '../routes/(site)/+page.server';
import type { actions as registerActions, load as registerLoad } from '../routes/(site)/register/[[code]]/+page.server';
import type { actions as twoFactorActions } from '../routes/(site)/two-factor-challenge/+page.server';
import type { actions as loginActions, load as loginLoad } from '../routes/(site)/login/+page.server';

type Loaded<T extends (...args: never[]) => unknown> = Exclude<Awaited<ReturnType<T>>, void>;
type ActionResult<T> = T extends (...args: never[]) => infer R ? Exclude<Awaited<R>, void> extends infer V ? (V extends { data: infer D } ? D : V) : never : never;

/** Every page has these (Layout.svelte gets exactly this). */
export type LayoutData = Loaded<typeof layoutLoad>;

export type HomeData = LayoutData & Loaded<typeof homeLoad>;

export type RegisterData = LayoutData & Loaded<typeof registerLoad>;
export type RegisterForm = ActionResult<typeof registerActions.default> | null;

export type TwoFactorForm = ActionResult<typeof twoFactorActions.default> | null;

export type LoginData = LayoutData & Loaded<typeof loginLoad>;
export type LoginForm = ActionResult<typeof loginActions.default> | null;

/** The theme the site was built with (THEME at build time). */
declare const __OCTANE_CMS_THEME__: string;
export const themeName: string = typeof __OCTANE_CMS_THEME__ === 'string' ? __OCTANE_CMS_THEME__ : 'habbo-template';

/** Whether the theme in use has the changelog switched on (housekeeping: Theme settings → Changelog). */
export const changelogOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.changelog === '1';

/** Whether the theme in use has the event calendar switched on (housekeeping: Theme settings → Event calendar). */
export const eventsOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.events === '1';

/** Whether the theme in use has the battle pass switched on (housekeeping: Theme settings → Battle pass). */
export const battlePassOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.battlepass === '1';

/** Whether the theme in use has the games switched on (housekeeping: Theme settings → Games). */
export const gamesOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.games === '1';

/** Whether the theme in use has the radio on the website (housekeeping: Theme settings → Radio). */
export const radioOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.radio === '1';

/** Whether the theme in use has the livecam switched on (housekeeping: Theme settings → Livecam). */
export const livecamOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.livecam === '1';

/** Whether the theme in use shows the help articles as the help center (housekeeping: Theme settings → Help articles). */
export const helpArticlesOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.help_articles === '1';

/** Whether the theme in use has the achievements page switched on (housekeeping: Theme settings → Achievements). */
export const achievementsOn = (themeSettings: Record<string, Record<string, string>> | undefined): boolean => themeSettings?.[themeName]?.achievements === '1';

import type { actions as forgotActions, load as forgotLoad } from '../routes/(site)/forgot-password/+page.server';
import type { actions as resetActions } from '../routes/(site)/reset-password/[token]/+page.server';
import type { load as bannedLoad } from '../routes/(site)/banned/+page.server';
import type { actions as maintenanceActions, load as maintenanceLoad } from '../routes/(bare)/maintenance/+page.server';
import type { actions as twoFactorSettingsActions, load as twoFactorSettingsLoad } from '../routes/(site)/user/settings/two-factor/+page.server';

export type ForgotPasswordData = LayoutData & Loaded<typeof forgotLoad>;
export type ForgotPasswordForm = ActionResult<typeof forgotActions.default> | null;
export type ResetPasswordForm = ActionResult<typeof resetActions.default> | null;
export type BannedData = LayoutData & Loaded<typeof bannedLoad>;
export type MaintenanceData = LayoutData & Loaded<typeof maintenanceLoad>;
export type MaintenanceForm = ActionResult<typeof maintenanceActions.login> | ActionResult<typeof maintenanceActions.redeem> | null;
export type TwoFactorSettingsData = LayoutData & Loaded<typeof twoFactorSettingsLoad>;
export type TwoFactorSettingsForm =
	| ActionResult<typeof twoFactorSettingsActions.enable>
	| ActionResult<typeof twoFactorSettingsActions.confirm>
	| ActionResult<typeof twoFactorSettingsActions.codes>
	| ActionResult<typeof twoFactorSettingsActions.disable>
	| null;

import type { actions as meActions, load as meLoad } from '../routes/(site)/user/me/+page.server';

export type MeData = LayoutData & Loaded<typeof meLoad>;
export type MeForm = ActionResult<typeof meActions.claimReferral> | null;

import type { actions as notificationsActions, load as notificationsLoad } from '../routes/(site)/user/notifications/+page.server';

export type NotificationsData = LayoutData & Loaded<typeof notificationsLoad>;
export type NotificationsForm = ActionResult<typeof notificationsActions.preferences> | ActionResult<typeof notificationsActions.readAll> | null;

import type { actions as accountActions, load as accountLoad } from '../routes/(site)/user/settings/account/+page.server';
import type { actions as passwordActions } from '../routes/(site)/user/settings/password/+page.server';
import type { actions as sessionActions, load as sessionLoad } from '../routes/(site)/user/settings/session-logs/+page.server';

export type SettingsAccountData = LayoutData & Loaded<typeof accountLoad>;
export type SettingsAccountForm =
	| ActionResult<typeof accountActions.update>
	| ActionResult<typeof accountActions.preferences>
	| ActionResult<typeof accountActions.removeFriends>
	| ActionResult<typeof accountActions.unlinkSocial>
	| null;
export type SettingsPasswordData = LayoutData;
export type SettingsPasswordForm = ActionResult<typeof passwordActions.default> | null;
export type SettingsSessionLogsData = LayoutData & Loaded<typeof sessionLoad>;
export type SettingsSessionLogsForm = ActionResult<typeof sessionActions.endOthers> | null;

import type { load as gameLoad } from '../routes/(bare)/game/nitro/+page.server';
import type { load as livecamLoad } from '../routes/(site)/community/livecam/+page.server';

export type GameData = LayoutData & Loaded<typeof gameLoad>;
export type LivecamData = LayoutData & Loaded<typeof livecamLoad>;

import type { load as articlesLoad } from '../routes/(site)/community/articles/+page.server';
import type { actions as articleActions, load as articleLoad } from '../routes/(site)/community/article/[slug]/+page.server';
import type { load as staffLoad } from '../routes/(site)/community/staff/+page.server';
import type { load as teamsLoad } from '../routes/(site)/community/teams/+page.server';
import type { load as photosLoad } from '../routes/(site)/community/photos/+page.server';
import type { load as leaderboardLoad } from '../routes/(site)/leaderboard/+page.server';
import type { load as rulesLoad } from '../routes/(site)/help-center/rules/+page.server';

export type ArticlesData = LayoutData & Loaded<typeof articlesLoad>;
export type ArticleData = LayoutData & Loaded<typeof articleLoad>;
export type ArticleForm =
	| ActionResult<typeof articleActions.comment>
	| ActionResult<typeof articleActions.deleteComment>
	| ActionResult<typeof articleActions.react>
	| null;
export type StaffData = LayoutData & Loaded<typeof staffLoad>;
export type TeamsData = LayoutData & Loaded<typeof teamsLoad>;
export type PhotosData = LayoutData & Loaded<typeof photosLoad>;
export type LeaderboardData = LayoutData & Loaded<typeof leaderboardLoad>;
export type RulesData = LayoutData & Loaded<typeof rulesLoad>;

import type { load as applicationsLoad } from '../routes/(site)/community/staff-applications/+page.server';
import type { actions as applyActions, load as applyLoad } from '../routes/(site)/community/staff-applications/[position]/+page.server';
import type { load as valuesLoad } from '../routes/(site)/values/+page.server';
import type { load as valueLoad } from '../routes/(site)/values/[value]/+page.server';

/** Staff and team applications share these (data.kind / data.position.kind tell them apart). */
export type ApplicationsData = LayoutData & Omit<Loaded<typeof applicationsLoad>, 'kind'> & { kind: 'rank' | 'team' };
export type ApplyData = LayoutData & Loaded<typeof applyLoad>;
export type ApplyForm = ActionResult<typeof applyActions.default> | null;
export type RareValuesData = LayoutData & Omit<Loaded<typeof valuesLoad>, 'title'> & { title: string | null };
export type RareValueData = LayoutData & Loaded<typeof valueLoad>;

import type { knowledgeBaseHome, ticketHome } from './server/help/center';
import type { load as helpSectionLoad } from '../routes/(site)/help-center/sections/[slug]/+page.server';
import type { load as helpArticleLoad } from '../routes/(site)/help-center/articles/[slug]/+page.server';
import type { load as helpSearchLoad } from '../routes/(site)/help-center/search/+page.server';
import type { load as helpRequestsLoad } from '../routes/(site)/help-center/requests/+page.server';
import type { load as ticketCreateLoad } from '../routes/(site)/help-center/tickets/create/+page.server';
import type { actions as ticketCreateActions } from '../routes/(site)/help-center/tickets/create/+page.server';
import type { actions as ticketActions, load as ticketLoad } from '../routes/(site)/help-center/tickets/[id]/+page.server';
import type { load as ticketsLoad } from '../routes/(site)/help-center/tickets/all/+page.server';

export type HelpCenterData = LayoutData & Awaited<ReturnType<typeof ticketHome>>;
/** The help articles (Theme settings → Help articles): front page, a section, an article, search, My requests. */
export type HelpHomeData = LayoutData & Awaited<ReturnType<typeof knowledgeBaseHome>>;
export type HelpSectionData = LayoutData & Loaded<typeof helpSectionLoad>;
export type HelpArticleData = LayoutData & Loaded<typeof helpArticleLoad>;
export type HelpSearchData = LayoutData & Loaded<typeof helpSearchLoad>;
export type HelpRequestsData = LayoutData & Loaded<typeof helpRequestsLoad>;
/** New ticket and edit ticket share it: data.ticket is null for a new one. */
export type TicketFormData = LayoutData & Omit<Loaded<typeof ticketCreateLoad>, 'ticket'> & { ticket: { id: number; category_id: number | null; title: string; content: string } | null };
export type TicketFormForm = ActionResult<typeof ticketCreateActions.default> | null;
export type TicketData = LayoutData & Loaded<typeof ticketLoad>;
export type TicketForm =
	| ActionResult<typeof ticketActions.reply>
	| ActionResult<typeof ticketActions.toggle>
	| ActionResult<typeof ticketActions.deleteReply>
	| null;
export type TicketsData = LayoutData & Loaded<typeof ticketsLoad>;

import type { actions as shopActions, load as shopLoad } from '../routes/(site)/shop/[[category]]/+page.server';

export type ShopData = LayoutData & Loaded<typeof shopLoad>;
export type ShopForm = ActionResult<typeof shopActions.buy> | ActionResult<typeof shopActions.voucher> | null;

import type { actions as userHomeActions, load as userHomeLoad } from '../routes/(site)/home/[username]/+page.server';

export type UserHomeData = LayoutData & Loaded<typeof userHomeLoad>;
export type UserHomeForm =
	| ActionResult<typeof userHomeActions.save>
	| ActionResult<typeof userHomeActions.buy>
	| ActionResult<typeof userHomeActions.message>
	| ActionResult<typeof userHomeActions.deleteMessage>
	| ActionResult<typeof userHomeActions.rate>
	| null;
/** A placed home item, a home shop item and an inventory entry (for theme components). */
export type { InventoryEntry as HomeInventoryEntry, PlacedItem as HomePlacedItem, ShopItem as HomeShopItem, WidgetData as HomeWidgetData } from './server/homes';

import type { actions as drawBadgeActions, load as drawBadgeLoad } from '../routes/(site)/draw-badge/+page.server';

export type DrawBadgeData = LayoutData & Loaded<typeof drawBadgeLoad>;
export type DrawBadgeForm = ActionResult<typeof drawBadgeActions.buy> | null;

import type { load as communityLoad } from '../routes/(site)/community/+page.server';
import type { actions as tagsActions, load as tagsLoad } from '../routes/(site)/community/tags/+page.server';
import type { load as vacanciesLoad } from '../routes/(site)/community/vacancies/+page.server';

export type CommunityData = LayoutData & Loaded<typeof communityLoad>;
export type TagsData = LayoutData & Loaded<typeof tagsLoad>;

import type { load as changelogLoad } from '../routes/(site)/changelog/+page.server';

export type ChangelogData = LayoutData & Loaded<typeof changelogLoad>;

import type { load as eventsLoad } from '../routes/(site)/community/events/+page.server';
import type { load as battlePassLoad } from '../routes/(site)/battle-pass/+page.server';

export type EventsData = LayoutData & Loaded<typeof eventsLoad>;
export type BattlePassData = LayoutData & Loaded<typeof battlePassLoad>;

import type { load as gamesLoad } from '../routes/(site)/games/+page.server';
import type { load as fastFoodLoad } from '../routes/(site)/games/fastfood/+page.server';
import type { load as lostMonkeyLoad } from '../routes/(site)/games/lostmonkey/+page.server';
import type { load as splashDuelLoad } from '../routes/(site)/games/splashduel/+page.server';
import type { load as splatArenaLoad } from '../routes/(site)/games/splatarena/+page.server';
import type { load as lidoDivingLoad } from '../routes/(site)/games/lidodiving/+page.server';
import type { load as snowStormLoad } from '../routes/(site)/games/snowstorm/+page.server';
import type { load as gameHighscoresLoad } from '../routes/(site)/games/highscores/+page.server';

export type GamesData = LayoutData & Loaded<typeof gamesLoad>;
export type FastFoodData = LayoutData & Loaded<typeof fastFoodLoad>;
export type LostMonkeyData = LayoutData & Loaded<typeof lostMonkeyLoad>;
export type SplashDuelData = LayoutData & Loaded<typeof splashDuelLoad>;
export type SplatArenaData = LayoutData & Loaded<typeof splatArenaLoad>;
export type LidoDivingData = LayoutData & Loaded<typeof lidoDivingLoad>;
export type SnowStormData = LayoutData & Loaded<typeof snowStormLoad>;
export type GameHighscoresData = LayoutData & Loaded<typeof gameHighscoresLoad>;

import type { load as achievementsLoad } from '../routes/(site)/community/achievements/+page.server';

export type AchievementsData = LayoutData & Loaded<typeof achievementsLoad>;
export type TagsForm = ActionResult<typeof tagsActions.add> | ActionResult<typeof tagsActions.remove> | ActionResult<typeof tagsActions.fight> | null;
export type VacanciesData = LayoutData & Loaded<typeof vacanciesLoad>;

import type { actions as socialSignupActions, load as socialSignupLoad } from '../routes/(site)/auth/complete/+page.server';

export type SocialSignupData = LayoutData & Loaded<typeof socialSignupLoad>;
export type SocialSignupForm = ActionResult<typeof socialSignupActions.default> | null;
export type SocialProvider = LayoutData['socialProviders'][number];

import type { load as playingLoad } from '../routes/(site)/playing/[slug]/+page.server';

export type PlayingData = LayoutData & Loaded<typeof playingLoad>;

import type { load as roomsLoad } from '../routes/(site)/community/rooms/+page.server';
import type { load as fansitesLoad } from '../routes/(site)/community/fansites/+page.server';

export type RoomsData = LayoutData & Loaded<typeof roomsLoad>;
export type FansitesData = LayoutData & Loaded<typeof fansitesLoad>;

import type { actions as prepaidActions, load as prepaidLoad } from '../routes/(site)/shop/prepaid/+page.server';
import type { load as shopHistoryLoad } from '../routes/(site)/shop/history/+page.server';
import type { load as shopTopupLoad } from '../routes/(site)/shop/topup/+page.server';
import type { actions as exchangeActions, load as shopExchangeLoad } from '../routes/(site)/shop/exchange/+page.server';

export type ShopPrepaidData = LayoutData & Loaded<typeof prepaidLoad>;
export type ShopPrepaidForm = ActionResult<typeof prepaidActions.voucher> | null;
export type ShopHistoryData = LayoutData & Loaded<typeof shopHistoryLoad>;
export type ShopTopupData = LayoutData & Loaded<typeof shopTopupLoad>;
/** Shop → Exchange: points for diamonds and back. */
export type ShopExchangeData = LayoutData & Loaded<typeof shopExchangeLoad>;
export type ShopExchangeForm = ActionResult<typeof exchangeActions.trade> | null;

import type { load as collectiblesLoad } from '../routes/(site)/collectibles/[[slug]]/+page.server';

export type CollectiblesData = LayoutData & Loaded<typeof collectiblesLoad>;

import type { load as pollsLoad } from '../routes/(site)/community/polls/+page.server';
import type { actions as pollActions, load as pollLoad } from '../routes/(site)/community/polls/[id]/+page.server';

/** Community → Polls, and one poll with its vote. */
export type PollsData = LayoutData & Loaded<typeof pollsLoad>;
export type PollData = LayoutData & Loaded<typeof pollLoad>;

import type { load as hotelGroupsLoad } from '../routes/(site)/community/groups/+page.server';
import type { load as hotelGroupLoad } from '../routes/(site)/community/groups/[id]/+page.server';
import type { load as hotelGroupThreadLoad } from '../routes/(site)/community/groups/[id]/forum/[thread]/+page.server';

export type HotelGroupsData = LayoutData & Loaded<typeof hotelGroupsLoad>;
export type HotelGroupData = LayoutData & Loaded<typeof hotelGroupLoad>;
export type HotelGroupThreadData = LayoutData & Loaded<typeof hotelGroupThreadLoad>;
export type PollForm = ActionResult<typeof pollActions.default> | null;

import type { load as verifyMailLoad } from '../routes/(site)/verify-mail/[token]/+page.server';

export type VerifyMailData = LayoutData & Loaded<typeof verifyMailLoad>;

import type { load as radioLoad } from '../routes/(site)/community/radio/+page.server';
import type { load as radioDeskLoad } from '../routes/(site)/community/radio/desk/+page.server';
export type RadioData = LayoutData & Loaded<typeof radioLoad>;
export type RadioDeskData = LayoutData & Loaded<typeof radioDeskLoad>;
