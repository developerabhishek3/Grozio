import { getT } from "@/lib/i18n/server";
import { getStoreLocation } from "@/server/store";
import { reverseGeocode } from "@/server/reverse-geocode";
import { Card } from "@/components/ui";
import { PersistResolvedLocation } from "@/components/store/persist-resolved-location";

function line(parts: (string | undefined)[]) {
  return parts.filter(Boolean).join(", ");
}

/** Shows the GPS place saved for this browser, including street details after reverse geocoding. */
export async function CurrentLocationCard() {
  const [{ t, lang }, loc] = await Promise.all([getT(), getStoreLocation()]);
  if (!loc) {
    return (
      <Card className="p-4 text-sm">
        <h2 className="mb-1 font-bold">{t("loc.details")}</h2>
        <p className="text-gray-600">{t("loc.noneSaved")}</p>
      </Card>
    );
  }
  const coarse = !loc.house && !loc.road && !loc.locality && !loc.nearby;
  const place = coarse ? { ...loc, ...(await reverseGeocode(loc.lat, loc.lng, lang)) } : loc;
  const address = place.formatted || line([place.house, place.nearby, place.locality, place.road, place.city, place.district, place.state, place.pinCode]) || place.label;
  return (
    <Card className="p-4 text-sm">
      <PersistResolvedLocation location={place.formatted || place.nearby || place.road ? place : loc} />
      <h2 className="mb-2 font-bold">{t("loc.details")}</h2>
      <div className="font-semibold">{place.label || t("loc.current")}</div>
      <p className="mt-1 text-gray-700">{address}</p>
      <dl className="mt-3 grid gap-1 text-gray-600 sm:grid-cols-2">
        {place.house ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("addr.house")}</dt>
            <dd>{place.house}</dd>
          </div>
        ) : null}
        {place.locality ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("addr.locality")}</dt>
            <dd>{place.locality}</dd>
          </div>
        ) : null}
        {place.nearby ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("loc.nearby")}</dt>
            <dd>{place.nearby}</dd>
          </div>
        ) : null}
        {place.road ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("addr.road")}</dt>
            <dd>{place.road}</dd>
          </div>
        ) : null}
        {place.city ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("addr.city")}</dt>
            <dd>{place.city}</dd>
          </div>
        ) : null}
        {place.pinCode ? (
          <div>
            <dt className="text-xs font-bold uppercase text-gray-500">{t("addr.pin")}</dt>
            <dd>{place.pinCode}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-xs font-bold uppercase text-gray-500">{t("loc.coordinates")}</dt>
          <dd>
            {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
