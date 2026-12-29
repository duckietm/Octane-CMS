/** A Google AdSense publisher ID as Google shows it (pub-1234567890123456, in the ad code with ca- before it). */
const PUBLISHER = /^(?:ca-)?(pub-\d{16})$/;

export const isPublisherId = (value: string): boolean => PUBLISHER.test(value.trim());

/** The line of ads.txt that lets Google sell the ads of this site; the last part is Google's own ID, the same for everybody. Null without a good ID. */
export const adsTxt = (publisher: string): string | null => {
	const id = PUBLISHER.exec(publisher.trim())?.[1];
	return id ? `google.com, ${id}, DIRECT, f08c47fec0942fa0\n` : null;
};
