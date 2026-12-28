/**
 * Branded launch screen for the installed app, shown once per launch.
 * Android's own splash can only show the app icon on a flat colour, so this follows it.
 * The script runs before first paint; the fade-out is CSS only, so it can never get stuck.
 */
const SHOW_ON_LAUNCH = `(function(){try{var s=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;if(!s||sessionStorage.getItem('dt-splash'))return;sessionStorage.setItem('dt-splash','1');document.getElementById('app-splash').setAttribute('data-show','');}catch(e){}})();`;

export function AppSplash() {
  return (
    <>
      <div id="app-splash" className="app-splash no-print" aria-hidden="true" suppressHydrationWarning>
        <div className="app-splash-logo" />
        <div className="app-splash-art" />
      </div>
      <script dangerouslySetInnerHTML={{ __html: SHOW_ON_LAUNCH }} />
    </>
  );
}
