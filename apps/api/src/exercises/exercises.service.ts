import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../access/principal.js';
import { AuditService } from '../audit/audit.service.js';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { MediaStorage } from '../media/media-storage.js';
import { MEDIA_TYPES, type MediaType } from '../media/media-types.js';
import type {
  ExerciseApproval,
  ExerciseChoices,
  ExerciseContent,
  ExerciseVersionView,
  ExerciseView,
} from './exercise.schemas.js';
import { findPrescribable } from './prescribable.js';

type Clinician = Principal & { clinicianId: string };

@Injectable()
export class ExercisesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorage,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(): Promise<ExerciseView[]> {
    const rows = await this.prisma.exercise.findMany({ include: withVersions });
    const items = await Promise.all(rows.map((row) => this.toView(row)));
    const name = (item: ExerciseView) => (item.approved ?? item.draft)?.name ?? '';
    return items.sort((a, b) => name(a).localeCompare(name(b)));
  }

  async listPrescribable(): Promise<ExerciseChoices['items']> {
    const versions = await findPrescribable(this.prisma, this.env);
    return versions
      .map(({ id, exerciseId, name, isPlaceholder }) => ({ versionId: id, exerciseId, name, isPlaceholder }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async get(exerciseId: string): Promise<ExerciseView> {
    const row = await this.prisma.exercise.findUnique({ where: { id: exerciseId }, include: withVersions });
    if (!row) throw ApiError.notFound();
    return this.toView(row);
  }

  async create(clinician: Clinician, content: ExerciseContent): Promise<ExerciseView> {
    await this.assertMediaUsable(this.prisma, content.mediaId);
    const { id } = await this.prisma.exercise.create({
      data: {
        versions: {
          create: {
            ...content,
            versionNumber: 1,
            isPlaceholder: false,
            writtenById: clinician.clinicianId,
          },
        },
      },
    });
    return this.get(id);
  }

  /** Saves changes to the draft, starting one if the newest version is already approved. */
  async saveDraft(clinician: Clinician, exerciseId: string, content: ExerciseContent): Promise<ExerciseView> {
    await this.changeVersions(exerciseId, async (tx, newest) => {
      await this.assertMediaUsable(tx, content.mediaId);
      if (newest.approvedAt) {
        await tx.exerciseVersion.create({
          data: {
            ...content,
            exerciseId,
            versionNumber: newest.versionNumber + 1,
            // Made-up content stays marked as made up, whoever edits it.
            isPlaceholder: newest.isPlaceholder,
            writtenById: clinician.clinicianId,
          },
        });
      } else {
        await tx.exerciseVersion.update({
          where: { id: newest.id },
          data: {
            ...content,
            writtenById: clinician.clinicianId,
            submittedAt: null,
            revision: { increment: 1 },
          },
        });
      }
    });
    return this.get(exerciseId);
  }

  async submitDraft(exerciseId: string): Promise<ExerciseView> {
    await this.changeVersions(exerciseId, async (tx, newest) => {
      if (newest.approvedAt) throw noDraft();
      await tx.exerciseVersion.update({ where: { id: newest.id }, data: { submittedAt: new Date() } });
    });
    return this.get(exerciseId);
  }

  /** Throws the draft away. An exercise that was never approved goes with it. */
  async discardDraft(exerciseId: string): Promise<void> {
    await this.changeVersions(exerciseId, async (tx, newest) => {
      if (newest.approvedAt) throw noDraft();
      await tx.exerciseVersion.delete({ where: { id: newest.id } });
      if (newest.versionNumber === 1) await tx.exercise.delete({ where: { id: exerciseId } });
    });
  }

  /** Makes the reviewed wording the one clinicians prescribe. From then on it cannot be changed. */
  async approve(
    clinician: Clinician,
    exerciseId: string,
    { versionId, revision }: ExerciseApproval,
    requestId?: string,
  ): Promise<ExerciseView> {
    if (!clinician.canApproveExercises) throw ApiError.forbidden();
    await this.changeVersions(exerciseId, async (tx, newest) => {
      if (newest.approvedAt) throw noDraft();
      const isWhatTheySaw = newest.id === versionId && newest.revision === revision;
      if (!newest.submittedAt || !isWhatTheySaw) {
        throw ApiError.conflict('DRAFT_CHANGED', 'The draft changed after it was opened. Review it again.');
      }
      await tx.exerciseVersion.update({
        where: { id: newest.id },
        data: { approvedAt: new Date(), approvedById: clinician.clinicianId },
      });
      await this.audit.record(
        {
          action: 'exercise.approved',
          actorUserId: clinician.userId,
          targetType: 'exercise',
          targetId: exerciseId,
          requestId,
        },
        tx,
      );
    });
    return this.get(exerciseId);
  }

  async setRetired(
    clinician: Clinician,
    exerciseId: string,
    retired: boolean,
    requestId?: string,
  ): Promise<ExerciseView> {
    if (!clinician.canApproveExercises) throw ApiError.forbidden();
    await this.changeVersions(exerciseId, async (tx) => {
      await tx.exercise.update({
        where: { id: exerciseId },
        data: { retiredAt: retired ? new Date() : null },
      });
      await this.audit.record(
        {
          action: retired ? 'exercise.retired' : 'exercise.restored',
          actorUserId: clinician.userId,
          targetType: 'exercise',
          targetId: exerciseId,
          requestId,
        },
        tx,
      );
    });
    return this.get(exerciseId);
  }

  /** One change to an exercise at a time, starting from its newest version. */
  private async changeVersions(
    exerciseId: string,
    change: (tx: Prisma.TransactionClient, newest: VersionRow) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "exercises" WHERE "id" = ${exerciseId}::uuid FOR UPDATE`;
      const newest = await tx.exerciseVersion.findFirst({
        where: { exerciseId },
        orderBy: { versionNumber: 'desc' },
        include: versionDetails,
      });
      if (!newest) throw ApiError.notFound();
      await change(tx, newest);
    });
  }

  private async assertMediaUsable(tx: Prisma.TransactionClient, mediaId: string | null): Promise<void> {
    if (!mediaId) return;
    const found = await tx.exerciseMedia.count({ where: { id: mediaId, checkedAt: { not: null } } });
    if (!found) throw ApiError.conflict('MEDIA_NOT_USABLE', 'Upload the photo or video first.');
  }

  private async toView(row: ExerciseRow): Promise<ExerciseView> {
    const approved = row.versions.find((version) => version.approvedAt);
    const draft = row.versions.find((version) => !version.approvedAt);
    return {
      id: row.id,
      retired: row.retiredAt !== null,
      approved: approved ? await this.toVersionView(approved) : null,
      draft: draft ? await this.toVersionView(draft) : null,
    };
  }

  private async toVersionView(row: VersionRow): Promise<ExerciseVersionView> {
    return {
      id: row.id,
      versionNumber: row.versionNumber,
      revision: row.revision,
      status: row.approvedAt ? 'approved' : row.submittedAt ? 'in_review' : 'draft',
      name: row.name,
      instructions: row.instructions,
      precautions: row.precautions,
      media: row.media && {
        id: row.media.id,
        kind: MEDIA_TYPES[row.media.contentType as MediaType].kind,
        url: await this.storage.viewLink(row.media.id),
        description: row.mediaDescription ?? '',
      },
      isPlaceholder: row.isPlaceholder,
      writtenBy: row.writtenBy?.displayName ?? null,
      approvedBy: row.approvedBy?.displayName ?? null,
      approvedAt: row.approvedAt?.toISOString() ?? null,
    };
  }
}

const noDraft = () => ApiError.conflict('NO_DRAFT', 'There are no changes waiting for this exercise.');

const versionDetails = {
  media: true,
  writtenBy: { select: { displayName: true } },
  approvedBy: { select: { displayName: true } },
} satisfies Prisma.ExerciseVersionInclude;

const withVersions = {
  versions: { orderBy: { versionNumber: 'desc' }, include: versionDetails },
} satisfies Prisma.ExerciseInclude;

type VersionRow = Prisma.ExerciseVersionGetPayload<{ include: typeof versionDetails }>;
type ExerciseRow = Prisma.ExerciseGetPayload<{ include: typeof withVersions }>;
