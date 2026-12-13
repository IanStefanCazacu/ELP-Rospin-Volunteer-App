-- Public verification ids for badges shared to LinkedIn (set lazily, once, when first shared).
ALTER TABLE "AchievementAward" ADD COLUMN "publicId" TEXT;
CREATE UNIQUE INDEX "AchievementAward_publicId_key" ON "AchievementAward"("publicId");
ALTER TABLE "AchievementAward" ADD CONSTRAINT "AchievementAward_publicId_format" CHECK ("publicId" IS NULL OR "publicId" ~ '^[A-Za-z0-9_-]{22}$');
