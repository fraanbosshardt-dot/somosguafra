-- Optional metadata; existing movements and obligations remain unchanged.
BEGIN;
ALTER TABLE "Transaction" ADD COLUMN "receiptMethod" TEXT,
  ADD COLUMN "chequeTaxRate" DECIMAL(6,3);
ALTER TABLE "Obligation" ADD COLUMN "receiptMethod" TEXT,
  ADD COLUMN "chequeGrossAmount" DECIMAL(18,2),
  ADD COLUMN "chequeTaxRate" DECIMAL(6,3),
  ADD COLUMN "chequeAccountId" TEXT;
ALTER TABLE "Obligation" ADD CONSTRAINT "Obligation_cheque_amounts_check" CHECK (
  ("sourceType" IS DISTINCT FROM 'cheque' AND "chequeGrossAmount" IS NULL AND "chequeTaxRate" IS NULL)
  OR ("sourceType" = 'cheque' AND "direction" = 'RECEIVABLE' AND "receiptMethod" = 'CHEQUE'
    AND "chequeGrossAmount" IS NOT NULL AND "chequeGrossAmount" > 0
    AND "chequeTaxRate" IS NOT NULL AND "chequeTaxRate" >= 0 AND "chequeTaxRate" < 100 AND "amount" > 0)
);
COMMIT;
