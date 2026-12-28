export type Device = { ios: boolean; android: boolean; inApp: boolean };

/** Browsers built into Instagram, Facebook, WhatsApp and similar apps cannot install web apps. */
export function detectDevice(ua: string, touchPoints = 0): Device {
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const android = /Android/i.test(ua);
  const known = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|musical_ly|BytedanceWebview|Twitter|LinkedInApp|Pinterest|; wv\)/i.test(ua);
  // Every real iPhone browser includes "Safari/" in its name; pages inside other apps usually do not.
  return { ios, android, inApp: known || (ios && !/Safari\//.test(ua)) };
}

/** Marks a visit that came from the download button, so the install step opens right away. */
export const INSTALL_PARAM = "install";

/** Address that makes an in-app browser hand the page to Chrome (Android) or Safari (iPhone). */
export function externalBrowserUrl(href: string, device: Device): string | null {
  const url = new URL(href);
  url.hash = "";
  url.searchParams.set(INSTALL_PARAM, "1");
  if (device.android) {
    const scheme = url.protocol.replace(":", "");
    // If Chrome is missing, the same page opens again and shows the manual steps.
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
  }
  if (device.ios) return `x-safari-${url.href}`;
  return null;
}

/**
 * Inline script that moves Android visitors from Instagram or Facebook to Chrome as soon as the page's HTML has
 * arrived. Leaving any earlier stops the page from loading, which would strand visitors whose app blocks the switch.
 * Builds the same address as externalBrowserUrl. Runs once per visit, and never on the fallback page, so it
 * cannot loop.
 */
export const AUTO_OPEN_CHROME_SCRIPT = `(function(){try{var a=navigator.userAgent;if(!/Android/i.test(a)||!/Instagram|FBAN|FBAV|FB_IAB/i.test(a))return;var u=new URL(window.location.href);if(u.searchParams.has('${INSTALL_PARAM}')||sessionStorage.getItem('dt-chrome'))return;sessionStorage.setItem('dt-chrome','1');u.hash='';u.searchParams.set('${INSTALL_PARAM}','1');document.addEventListener('DOMContentLoaded',function(){window.location.href='intent://'+u.host+u.pathname+u.search+'#Intent;scheme='+u.protocol.replace(':','')+';package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(u.href)+';end';});}catch(e){}})();`;
