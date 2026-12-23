-- CreateTable
CREATE TABLE "hosted_database_applications" (
    "hosted_database_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hosted_database_applications_pkey" PRIMARY KEY ("hosted_database_id","application_id")
);

-- CreateIndex
CREATE INDEX "hosted_database_applications_application_id_idx" ON "hosted_database_applications"("application_id");

-- AddForeignKey
ALTER TABLE "hosted_database_applications" ADD CONSTRAINT "hosted_database_applications_hosted_database_id_fkey" FOREIGN KEY ("hosted_database_id") REFERENCES "hosted_databases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hosted_database_applications" ADD CONSTRAINT "hosted_database_applications_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
