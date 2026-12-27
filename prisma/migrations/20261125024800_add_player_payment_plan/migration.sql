CREATE TYPE "PaymentPlan" AS ENUM ('regular', 'beca');

ALTER TABLE "Player"
ADD COLUMN "paymentPlan" "PaymentPlan" NOT NULL DEFAULT 'regular';
