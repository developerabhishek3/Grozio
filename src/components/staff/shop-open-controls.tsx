import { ActionForm } from "@/components/action-form";
import { Badge } from "@/components/ui";
import { staffSetShopOpen } from "@/app/actions/shop-open";
import type { ShopGate } from "@/server/shop-availability";
import type { ShopOpenOverride, ShopStatus } from "@prisma/client";

export function ShopOpenControls({
  shopId,
  status,
  gate,
  override,
  labels,
}: {
  shopId: string;
  status: ShopStatus;
  gate: ShopGate;
  override: ShopOpenOverride;
  labels: {
    openNow: string;
    closedNow: string;
    openShop: string;
    closeShop: string;
    useHours: string;
    confirmOpen: string;
    confirmClose: string;
    activateFirst: string;
  };
}) {
  const active = status === "ACTIVE";
  return (
    <div className="space-y-2">
      <Badge tone={gate.orderable ? "green" : "red"}>{gate.orderable ? labels.openNow : labels.closedNow}</Badge>
      {!active ? (
        <p className="text-xs text-gray-500">{labels.activateFirst}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {gate.orderable ? (
            <ActionForm action={staffSetShopOpen} submitLabel={labels.closeShop} submitVariant="danger" confirm={labels.confirmClose}>
              <input type="hidden" name="shopId" value={shopId} />
              <input type="hidden" name="mode" value="close" />
            </ActionForm>
          ) : (
            <ActionForm action={staffSetShopOpen} submitLabel={labels.openShop} submitVariant="primary" confirm={labels.confirmOpen}>
              <input type="hidden" name="shopId" value={shopId} />
              <input type="hidden" name="mode" value="open" />
            </ActionForm>
          )}
          {override !== "AUTO" && (
            <ActionForm action={staffSetShopOpen} submitLabel={labels.useHours} submitVariant="secondary">
              <input type="hidden" name="shopId" value={shopId} />
              <input type="hidden" name="mode" value="hours" />
            </ActionForm>
          )}
        </div>
      )}
    </div>
  );
}
