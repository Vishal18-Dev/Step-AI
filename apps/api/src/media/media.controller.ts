import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AllowRoles } from '../access/access.decorator.js';
import { ApiReturns } from '../common/api-docs.decorator.js';
import { ApiError } from '../common/api-error.js';
import { ZodBody, ZodPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { MediaStorage } from './media-storage.js';
import { MEDIA_TYPES, type MediaType, mediaTypeNames } from './media-types.js';

const newMediaSchema = z
  .object({ contentType: z.enum(mediaTypeNames), sizeBytes: z.number().int().positive() })
  .refine(({ contentType, sizeBytes }) => sizeBytes <= MEDIA_TYPES[contentType].maxBytes, {
    message: 'is too large',
    path: ['sizeBytes'],
  })
  .meta({ id: 'NewMedia' });

const mediaUploadSchema = z
  .object({
    id: z.uuid(),
    upload: z
      .object({ url: z.url(), headers: z.record(z.string(), z.string()) })
      .meta({ description: 'Send the file here with PUT and exactly these headers' }),
  })
  .meta({ id: 'MediaUpload' });

const checkedMediaSchema = z.object({ id: z.uuid(), url: z.url() }).meta({ id: 'CheckedMedia' });

/** Files go straight from the browser to storage. The API hands out the link, then checks the result. */
@ApiTags('exercises')
@Controller('exercise-media')
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorage,
  ) {}

  @Post()
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiReturns(mediaUploadSchema)
  async create(
    @ZodBody(newMediaSchema) body: z.infer<typeof newMediaSchema>,
  ): Promise<z.infer<typeof mediaUploadSchema>> {
    const { id } = await this.prisma.exerciseMedia.create({ data: body });
    return { id, upload: await this.storage.uploadLink(id, body.contentType, body.sizeBytes) };
  }

  @Post(':mediaId/check')
  @HttpCode(200)
  @AllowRoles('clinician')
  @ApiParam({ name: 'mediaId', schema: { type: 'string', format: 'uuid' } })
  @ApiReturns(checkedMediaSchema)
  async check(
    @Param('mediaId', new ZodPipe(z.uuid())) id: string,
  ): Promise<z.infer<typeof checkedMediaSchema>> {
    const media = await this.prisma.exerciseMedia.findUnique({ where: { id } });
    if (!media) throw ApiError.notFound();
    if (!media.checkedAt) {
      const stored = await this.storage.inspect(id);
      const type = MEDIA_TYPES[media.contentType as MediaType];
      if (stored?.sizeBytes !== media.sizeBytes || !type.matches(stored.firstBytes)) {
        throw ApiError.conflict('MEDIA_NOT_USABLE', 'The file did not arrive, or is not the type it claims.');
      }
      await this.prisma.exerciseMedia.updateMany({
        where: { id, checkedAt: null },
        data: { checkedAt: new Date() },
      });
    }
    return { id, url: await this.storage.viewLink(id) };
  }
}
