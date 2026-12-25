import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';

const UPLOAD_LINK_SECONDS = 30 * 60;
const VIEW_LINK_SECONDS = 60 * 60;

/** The private bucket that holds exercise photos and videos. Every link to it is signed and expires. */
@Injectable()
export class MediaStorage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(@Inject(ENV) env: Env) {
    this.bucket = env.MEDIA_BUCKET;
    this.client = new S3Client({
      endpoint: env.MEDIA_ENDPOINT,
      region: env.MEDIA_REGION,
      credentials: { accessKeyId: env.MEDIA_ACCESS_KEY, secretAccessKey: env.MEDIA_SECRET_KEY },
      // Buckets as a path rather than a subdomain, which every S3-compatible service accepts.
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
  }

  /**
   * A link that accepts one file of exactly this type and size. It cannot replace a file that is
   * already there, so nobody can swap the content after it has been checked.
   */
  async uploadLink(key: string, contentType: string, sizeBytes: number) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: sizeBytes,
      IfNoneMatch: '*',
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: UPLOAD_LINK_SECONDS,
      signableHeaders: new Set(['host', 'content-type', 'content-length', 'if-none-match']),
      unhoistableHeaders: new Set(['if-none-match']),
    });
    return { url, headers: { 'Content-Type': contentType, 'If-None-Match': '*' } };
  }

  viewLink(key: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: VIEW_LINK_SECONDS,
    });
  }

  /** What is really stored, or null if nothing is. */
  async inspect(key: string): Promise<{ sizeBytes: number; firstBytes: Uint8Array } | null> {
    try {
      const { Body, ContentRange } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: 'bytes=0-15' }),
      );
      if (!Body) return null;
      return {
        sizeBytes: Number(ContentRange?.split('/')[1]),
        firstBytes: await Body.transformToByteArray(),
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'NoSuchKey') return null;
      throw error;
    }
  }

  /** For development and tests. A real bucket is created, and kept private, by whoever runs the hosting. */
  async createBucketIfMissing(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    }
  }
}
