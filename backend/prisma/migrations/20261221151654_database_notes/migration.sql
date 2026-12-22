-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notes_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "database_notes" (
    "id" UUID NOT NULL,
    "database_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "edited_at" TIMESTAMP(3),

    CONSTRAINT "database_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "database_notes_database_id_created_at_idx" ON "database_notes"("database_id", "created_at");

-- CreateIndex
CREATE INDEX "database_notes_created_at_idx" ON "database_notes"("created_at");

-- AddForeignKey
ALTER TABLE "database_notes" ADD CONSTRAINT "database_notes_database_id_fkey" FOREIGN KEY ("database_id") REFERENCES "databases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "database_notes" ADD CONSTRAINT "database_notes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
