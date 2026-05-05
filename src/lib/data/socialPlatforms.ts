export type SocialPlatform = {
  id: string;
  label: string;
  urlTemplate: string;
  usesHandle: boolean;
  implemented: boolean;
};

// urlTemplate uses {username} as the placeholder.
// usesHandle: true means the platform uses an @ handle (shown as placeholder hint).
export const socialPlatforms: SocialPlatform[] = [
  { id: 'Facebook',   label: 'Facebook',    urlTemplate: 'https://facebook.com/{username}',          usesHandle: false, implemented: true },
  { id: 'Instagram',  label: 'Instagram',   urlTemplate: 'https://instagram.com/{username}',          usesHandle: true,  implemented: true },
  { id: 'Twitter',    label: 'Twitter (X)', urlTemplate: 'https://x.com/{username}',                  usesHandle: true,  implemented: true },
  { id: 'LinkedIn',   label: 'LinkedIn',    urlTemplate: 'https://linkedin.com/in/{username}',         usesHandle: false, implemented: true },
  { id: 'YouTube',    label: 'YouTube',     urlTemplate: 'https://youtube.com/@{username}',            usesHandle: true,  implemented: true },
  { id: 'TikTok',     label: 'TikTok',      urlTemplate: 'https://tiktok.com/@{username}',             usesHandle: true,  implemented: true },
  { id: 'Threads',    label: 'Threads',     urlTemplate: 'https://threads.net/@{username}',            usesHandle: true,  implemented: false },
  { id: 'Pinterest',  label: 'Pinterest',   urlTemplate: 'https://pinterest.com/{username}',           usesHandle: false, implemented: false },
  { id: 'Snapchat',   label: 'Snapchat',    urlTemplate: 'https://snapchat.com/add/{username}',        usesHandle: true,  implemented: false },
  { id: 'Bluesky',    label: 'Bluesky',     urlTemplate: 'https://bsky.app/profile/{username}',        usesHandle: true,  implemented: false },
  { id: 'Mastodon',   label: 'Mastodon',    urlTemplate: '{username}',                                 usesHandle: true,  implemented: false },
  { id: 'Discord',    label: 'Discord',     urlTemplate: 'https://discord.com/users/{username}',       usesHandle: true,  implemented: false },
  { id: 'Twitch',     label: 'Twitch',      urlTemplate: 'https://twitch.tv/{username}',               usesHandle: false, implemented: false },
  { id: 'Reddit',     label: 'Reddit',      urlTemplate: 'https://reddit.com/u/{username}',            usesHandle: true,  implemented: false },
  { id: 'GitHub',     label: 'GitHub',      urlTemplate: 'https://github.com/{username}',              usesHandle: false, implemented: false },
  { id: 'Telegram',   label: 'Telegram',    urlTemplate: 'https://t.me/{username}',                   usesHandle: true,  implemented: false },
  { id: 'BeReal',     label: 'BeReal',      urlTemplate: 'https://bere.al/{username}',                usesHandle: true,  implemented: false }
];

export const implementedSocialPlatforms = socialPlatforms.filter((p) => p.implemented);
