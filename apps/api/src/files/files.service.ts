import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly publicUrl: string;
  private readonly maxBytes: number;
  private bucketReady = false;

  constructor(private readonly configService: ConfigService) {
    const endpoint = this.configService.get<string>('S3_ENDPOINT', 'http://localhost:9000');
    this.publicUrl = this.configService.get<string>('S3_PUBLIC_URL', endpoint);
    this.bucket = this.configService.get<string>('S3_BUCKET', 'nexusforum-uploads');
    const maxMb = Number(this.configService.get<number>('MAX_FILE_SIZE_MB', 10));
    this.maxBytes = maxMb * 1024 * 1024;

    this.s3 = new S3Client({
      region: this.configService.get<string>('S3_REGION', 'us-east-1'),
      endpoint,
      forcePathStyle: this.configService.get<string>('S3_FORCE_PATH_STYLE', 'true') === 'true',
      credentials: {
        accessKeyId: this.configService.get<string>('S3_ACCESS_KEY', 'nexus_minio_admin'),
        secretAccessKey: this.configService.get<string>('S3_SECRET_KEY', 'nexus_minio_secret_key'),
      },
    });
  }

  private async ensureBucket() {
    if (this.bucketReady) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketReady = true;
    } catch {
      try {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.bucketReady = true;
      } catch (err) {
        this.logger.warn(`Bucket check/create failed: ${(err as Error).message}`);
      }
    }
  }

  async uploadFile(file: Express.Multer.File, userId: string) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, PDF, TXT, MD',
      );
    }

    if (file.size > this.maxBytes) {
      throw new BadRequestException(
        `File exceeds maximum allowed size of ${Math.round(this.maxBytes / (1024 * 1024))}MB`,
      );
    }

    await this.ensureBucket();

    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const key = `uploads/${userId}/${Date.now()}-${uuidv4()}${ext}`;

    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );
    } catch (err) {
      this.logger.error(`Failed uploading file to object storage: ${(err as Error).message}`);
      throw new InternalServerErrorException('Object storage upload failed');
    }

    const base = this.publicUrl.replace(/\/$/, '');
    return {
      key,
      url: `${base}/${this.bucket}/${key}`,
      filename: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      isImage: file.mimetype.startsWith('image/'),
    };
  }
}
