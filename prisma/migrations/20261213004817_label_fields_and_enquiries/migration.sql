-- CreateEnum
CREATE TYPE "EnquiryKind" AS ENUM ('GIFTING', 'CORPORATE', 'WHOLESALE', 'RESTOCK');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "nutrition" TEXT,
ADD COLUMN     "shelfLife" TEXT,
ADD COLUMN     "storage" TEXT;

-- CreateTable
CREATE TABLE "Enquiry" (
    "id" TEXT NOT NULL,
    "kind" "EnquiryKind" NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "business" TEXT,
    "city" TEXT,
    "message" TEXT,
    "productId" TEXT,
    "variantKey" TEXT,
    "consentToContact" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handledAt" TIMESTAMP(3),

    CONSTRAINT "Enquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Enquiry_kind_handledAt_idx" ON "Enquiry"("kind", "handledAt");

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Every enquiry must be answerable.
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_contact_check" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);
