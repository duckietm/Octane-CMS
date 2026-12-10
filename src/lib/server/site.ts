import { imagerConfigured } from './imager/imager';
import { settings } from './settings';
import { type DateFormat, isDateFormat, isTimeFormat, type TimeFormat } from '#lib/datetime.ts';

const HABBO_IMAGER = 'https://www.habbo.com/habbo-imaging/avatarimage?figure=';
/** This site's own imager (AVATAR_* in .env); used instead of Habbo's while the setting still holds Habbo's address. */
const OWN_IMAGER = '/habbo-imaging/avatarimage?figure=';

/** The website_settings every page shows (header, logo, hotel name, links). */
export interface Site {
	hotelName: string;
	header: string;
	logo: string;
	discord: string;
	avatarImager: string;
	/** Where badge images are (website setting badges_path), ending in a slash. */
	badgesPath: string;
	/** Where the reception (login screen) images are (website setting reception_images_path), ending in a slash. */
	receptionPath: string;
	/** How dates and times look (website settings date_format and time_format). */
	dateFormat: DateFormat;
	timeFormat: TimeFormat;
}

const avatarImager = (setting: string | undefined): string => {
	const value = setting || HABBO_IMAGER;
	return value === HABBO_IMAGER && imagerConfigured() ? OWN_IMAGER : value;
};

export const site = async (): Promise<Site> => {
	const values = await settings();

	return {
		hotelName: values.get('hotel_name') ?? 'Hotel',
		header: values.get('cms_header') ?? '',
		logo: values.get('cms_logo') ?? '',
		discord: /^https?:\/\/[^\s"'<>]+$/.test(values.get('discord_invitation_link') ?? '') ? values.get('discord_invitation_link')! : '',
		avatarImager: avatarImager(values.get('avatar_imager')),
		badgesPath: (values.get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/'),
		receptionPath: (values.get('reception_images_path') ?? '/c_images/reception/').replace(/\/?$/, '/'),
		dateFormat: ((value) => (isDateFormat(value) ? value : 'locale'))(values.get('date_format') ?? ''),
		timeFormat: ((value) => (isTimeFormat(value) ? value : '24'))(values.get('time_format') ?? '')
	};
};
