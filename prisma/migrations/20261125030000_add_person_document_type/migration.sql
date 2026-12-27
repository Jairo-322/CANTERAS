CREATE TYPE "DocumentType" AS ENUM ('DNI', 'CE', 'Pasaporte');

ALTER TABLE "Person"
ADD COLUMN "documentType" "DocumentType" NOT NULL DEFAULT 'DNI';
