-- Let Super Admin and subadmin open or close any shop immediately.
CREATE TYPE "ShopOpenOverride" AS ENUM ('AUTO', 'OPEN', 'CLOSED');

ALTER TABLE "shops" ADD COLUMN "openOverride" "ShopOpenOverride" NOT NULL DEFAULT 'AUTO';
