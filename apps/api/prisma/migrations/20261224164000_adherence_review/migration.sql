-- CreateTable
CREATE TABLE "discomfort_reviews" (
    "report_id" UUID NOT NULL,
    "reviewed_by_id" UUID NOT NULL,
    "reviewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discomfort_reviews_pkey" PRIMARY KEY ("report_id")
);

-- AddForeignKey
ALTER TABLE "discomfort_reviews" ADD CONSTRAINT "discomfort_reviews_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "discomfort_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discomfort_reviews" ADD CONSTRAINT "discomfort_reviews_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TRIGGER "discomfort_reviews_append_only" BEFORE UPDATE OR DELETE ON "discomfort_reviews"
  FOR EACH ROW EXECUTE FUNCTION "reject_change"();
