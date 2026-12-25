-- AddForeignKey
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
