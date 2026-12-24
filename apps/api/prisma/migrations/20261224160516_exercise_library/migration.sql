-- AlterTable
ALTER TABLE "clinician_profiles" ADD COLUMN     "can_approve_exercises" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "exercise_versions" ADD COLUMN     "approved_by_id" UUID,
ADD COLUMN     "media_description" TEXT,
ADD COLUMN     "media_id" UUID,
ADD COLUMN     "precautions" TEXT,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "submitted_at" TIMESTAMPTZ(3),
ADD COLUMN     "written_by_id" UUID;

-- AlterTable
ALTER TABLE "exercises" ADD COLUMN     "retired_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "exercise_media" (
    "id" UUID NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exercise_media_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "exercise_versions" ADD CONSTRAINT "exercise_versions_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "exercise_media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_versions" ADD CONSTRAINT "exercise_versions_written_by_id_fkey" FOREIGN KEY ("written_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_versions" ADD CONSTRAINT "exercise_versions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "clinician_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An exercise has at most one draft.
CREATE UNIQUE INDEX "exercise_versions_one_draft" ON "exercise_versions"("exercise_id") WHERE "approved_at" IS NULL;

-- A photo or video always comes with words for people who cannot see it.
ALTER TABLE "exercise_versions" ADD CONSTRAINT "exercise_versions_media_described"
  CHECK (("media_id" IS NULL) = ("media_description" IS NULL));

-- Once a file has been checked, what it is cannot change.
CREATE TRIGGER "exercise_media_locked" BEFORE UPDATE OR DELETE ON "exercise_media"
  FOR EACH ROW WHEN (OLD."checked_at" IS NOT NULL) EXECUTE FUNCTION "reject_change"();
