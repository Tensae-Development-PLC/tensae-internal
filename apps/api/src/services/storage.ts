import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "../config";

export type StoredObject = {
  stream: Readable;
  size: number;
  mimeType: string;
};

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function assertAllowedMime(mimeType: string): void {
  if (!ALLOWED_MIME.has(mimeType)) {
    throw new Error("UNSUPPORTED_MIME");
  }
}

function localRoot(): string {
  return path.resolve(config.localStorageDir);
}

function localPath(key: string): string {
  const root = localRoot();
  const target = path.resolve(root, key);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return target;
}

let s3: S3Client | null = null;

function s3Client(): S3Client {
  if (!config.s3.accessKey || !config.s3.secretKey) {
    throw new Error("S3_ACCESS_KEY and S3_SECRET_KEY are required when STORAGE_DRIVER=s3");
  }
  if (!s3) {
    s3 = new S3Client({
      region: config.s3.region,
      endpoint: config.s3.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.s3.accessKey,
        secretAccessKey: config.s3.secretKey,
      },
    });
  }
  return s3;
}

export const storage = {
  bucket(): string {
    return config.storageDriver === "s3" ? config.s3.bucket : "local";
  },

  async ensureReady(): Promise<void> {
    if (config.storageDriver === "local") {
      await fs.mkdir(localRoot(), { recursive: true });
      return;
    }
    const client = s3Client();
    try {
      await client.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: config.s3.bucket }));
    }
  },

  async put(key: string, body: Buffer, mimeType: string): Promise<void> {
    if (config.storageDriver === "local") {
      const target = localPath(key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, body);
      return;
    }
    await s3Client().send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
      }),
    );
  },

  async get(key: string, mimeType: string): Promise<StoredObject> {
    if (config.storageDriver === "local") {
      const target = localPath(key);
      const stat = await fs.stat(target);
      return { stream: createReadStream(target), size: stat.size, mimeType };
    }
    const response = await s3Client().send(
      new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }),
    );
    if (!response.Body) {
      throw new Error("Stored object is empty");
    }
    return {
      stream: response.Body as Readable,
      size: response.ContentLength ?? 0,
      mimeType: response.ContentType ?? mimeType,
    };
  },

  async remove(key: string): Promise<void> {
    if (config.storageDriver === "local") {
      await fs.rm(localPath(key), { force: true });
      return;
    }
    await s3Client().send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
  },
};
