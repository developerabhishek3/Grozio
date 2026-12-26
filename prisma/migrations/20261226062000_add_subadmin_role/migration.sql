-- Add a restricted role for processing orders on behalf of vendors.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUBADMIN';
