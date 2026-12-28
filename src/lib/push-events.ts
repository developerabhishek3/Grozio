/** Order events that need an admin or subadmin to act, so they are pushed to closed apps too. */
export const STAFF_PUSH_EVENTS = ["new", "unaccepted_alert", "cancel_requested"] as const;
export type StaffPushEvent = (typeof STAFF_PUSH_EVENTS)[number];

export function isStaffPushEvent(event: string): event is StaffPushEvent {
  return (STAFF_PUSH_EVENTS as readonly string[]).includes(event);
}

const PUSH_HOSTS = [".googleapis.com", ".google.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];

/** The server posts to this URL, so only real browser push services are accepted. */
export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && PUSH_HOSTS.some((host) => url.hostname.endsWith(host));
  } catch {
    return false;
  }
}
