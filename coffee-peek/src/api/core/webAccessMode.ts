let publicBrowsing = false;

/** Public viewers never restore an account or send browser/account credentials. */
export const isPublicBrowsing = () => publicBrowsing;
export function setPublicBrowsing(value: boolean) { publicBrowsing = value; }
