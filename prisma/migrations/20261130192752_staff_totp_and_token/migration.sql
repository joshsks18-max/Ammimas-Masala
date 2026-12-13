/*
  Warnings:

  - Added the required column `trackingTokenEnc` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "trackingTokenEnc" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "StaffUser" ADD COLUMN     "totpLastStep" INTEGER;
