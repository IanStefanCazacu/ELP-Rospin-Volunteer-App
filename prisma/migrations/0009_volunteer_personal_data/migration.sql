-- Identity and payment details of manager-created volunteers (CNP, ID card, address, IBAN).
-- Values are encrypted by the application; the CHECKs refuse anything that is not an encrypted value.

-- CreateTable
CREATE TABLE "VolunteerPersonalData" (
    "userId" TEXT NOT NULL,
    "cnpIndex" TEXT NOT NULL,
    "cnp" TEXT NOT NULL,
    "idCard" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "iban" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VolunteerPersonalData_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "VolunteerPersonalData_cnpIndex_key" ON "VolunteerPersonalData"("cnpIndex");

-- AddForeignKey
ALTER TABLE "VolunteerPersonalData" ADD CONSTRAINT "VolunteerPersonalData_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerPersonalData" ADD CONSTRAINT "VolunteerPersonalData_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VolunteerPersonalData" ADD CONSTRAINT "VolunteerPersonalData_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only encrypted values ("pd1.<iv>.<ciphertext>.<tag>") may be stored, never plain text.
ALTER TABLE "VolunteerPersonalData" ADD CONSTRAINT "VolunteerPersonalData_encrypted_check" CHECK (
  "cnp" ~ '^pd1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
  AND "idCard" ~ '^pd1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
  AND "address" ~ '^pd1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
  AND "iban" ~ '^pd1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
  AND "cnpIndex" ~ '^[A-Za-z0-9_-]{43}$'
);
