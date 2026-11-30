import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import busboy from 'busboy';
import { GridFSBucket, ObjectId } from 'mongodb';
import { randomUUID } from 'node:crypto';

import { ApiError } from './api';
import { requireAdmin } from './auth';
import { getDatabase } from './db';
import { maxMediaStorageBytes, maxUploadBytes } from './env';
import { saveMediaAssets } from './repository';
import type { MediaAsset } from './types';

const extensions: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

interface SavedUpload {
  fields: Record<string, string>;
  files: Partial<Record<'video' | 'thumbnail', MediaAsset>>;
}

function getBucket(db: Awaited<ReturnType<typeof getDatabase>>) {
  return new GridFSBucket(db, { bucketName: 'media' });
}

async function removeGridFsFiles(ids: ObjectId[]) {
  if (!ids.length) return;
  const db = await getDatabase();
  const bucket = getBucket(db);
  await Promise.all(ids.map((id) => bucket.delete(id).catch(() => undefined)));
}

export async function parseUploads(request: Request): Promise<SavedUpload> {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    throw new ApiError('Expected a multipart upload.', 415);
  }
  if (!request.body) throw new ApiError('The upload body is empty.', 400);

  const db = await getDatabase();
  const bucket = getBucket(db);
  const parser = busboy({
    headers: Object.fromEntries(request.headers.entries()),
    limits: {
      files: 2,
      fields: 30,
      fieldNameSize: 100,
      fieldSize: 256 * 1024,
      fileSize: maxUploadBytes(),
      parts: 40,
    },
  });

  const fields: Record<string, string> = Object.create(null) as Record<string, string>;
  const files: SavedUpload['files'] = {};
  const uploadedIds: ObjectId[] = [];
  const activeFiles = new Set<Readable>();
  const seenFileFields = new Set<string>();
  const pending: Promise<void>[] = [];
  let settled = false;
  let finishedParsing = false;

  const result = new Promise<SavedUpload>((resolve, reject) => {
    const cleanup = async () => {
      await removeGridFsFiles(uploadedIds);
    };

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      parser.destroy();
      for (const file of activeFiles) file.destroy();
      void cleanup().then(() => reject(error));
    };

    parser.on('field', (name, value, info) => {
      if (settled) return;
      if ((info as { truncated?: boolean }).truncated) {
        fail(new ApiError('A form field is too large.', 413));
        return;
      }
      fields[name] = Buffer.isBuffer(value) ? value.toString('utf8') : String(value);
    });

    parser.on('file', (name, file, info) => {
      if (settled) {
        file.resume();
        return;
      }
      const field = name === 'thumbnail' ? 'thumbnail' : name === 'video' ? 'video' : null;
      if (!field) {
        file.resume();
        return;
      }
      if (seenFileFields.has(field)) {
        file.resume();
        fail(new ApiError('Only one ' + field + ' file is allowed.'));
        return;
      }
      seenFileFields.add(field);
      if (!extensions[info.mimeType]) {
        file.resume();
        fail(new ApiError('Unsupported ' + field + ' file type: ' + (info.mimeType || 'unknown') + '.'));
        return;
      }

      activeFiles.add(file);
      const task = (async () => {
        const id = new ObjectId();
        const filename = randomUUID() + extensions[info.mimeType];
        const kind = field === 'video' ? 'video' : 'image';
        let size = 0;
        file.on('data', (chunk: Buffer) => {
          size += chunk.length;
        });

        const upload = bucket.openUploadStream(filename, {
          id,
          metadata: { kind, mimeType: info.mimeType },
        });
        await pipeline(file, upload);
        activeFiles.delete(file);
        uploadedIds.push(id);

        if ((file as typeof file & { truncated?: boolean }).truncated) {
          throw new ApiError('The ' + field + ' file exceeds the upload size limit.', 413);
        }

        files[field] = {
          id: id.toHexString(),
          kind,
          originalName: String(info.filename || filename).slice(0, 255),
          mimeType: info.mimeType,
          sizeBytes: size,
          storedPath: 'gridfs:' + id.toHexString(),
          createdAt: new Date().toISOString(),
        };
      })().catch((error: unknown) => {
        activeFiles.delete(file);
        fail(error);
      });
      pending.push(task);
    });

    parser.on('filesLimit', () => fail(new ApiError('Only one video and one thumbnail may be uploaded.')));
    parser.on('fieldsLimit', () => fail(new ApiError('Too many form fields.', 413)));
    parser.on('partsLimit', () => fail(new ApiError('Too many upload parts.', 413)));
    parser.on('error', fail);
    parser.on('close', () => {
      if (!settled && !finishedParsing) {
        fail(new ApiError('The upload ended before all files were received.'));
      }
    });

    parser.on('finish', () => {
      finishedParsing = true;
      void Promise.all(pending)
        .then(async () => {
          if (settled) return;

          const current = await db
            .collection<MediaAsset>('media_assets')
            .aggregate<{ totalBytes: number }>([
              { $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } },
            ])
            .toArray();
          const currentBytes = current[0]?.totalBytes || 0;
          const newBytes = Object.values(files).reduce((total, asset) => total + (asset?.sizeBytes || 0), 0);
          if (currentBytes + newBytes > maxMediaStorageBytes()) {
            throw new ApiError(
              'This upload would exceed the configured MongoDB media-storage limit. Remove older uploaded media or increase MAX_MEDIA_STORAGE_MB.',
              413,
            );
          }

          await saveMediaAssets(Object.values(files).filter((asset): asset is MediaAsset => Boolean(asset)));
          settled = true;
          resolve({ fields, files });
        })
        .catch(fail);
    });
  });

  const source = Readable.from(request.body as unknown as AsyncIterable<Uint8Array>);
  source.on('error', (error) => parser.destroy(error));
  source.pipe(parser);
  return result;
}

export async function getMediaAsset(id: string): Promise<MediaAsset | null> {
  if (!/^[a-f\d]{24}$/i.test(id)) return null;
  const db = await getDatabase();
  return db.collection<MediaAsset & { _id: string }>('media_assets').findOne(
    { id },
    { projection: { _id: 0 } },
  );
}

export async function isMediaPublic(id: string) {
  const asset = await getMediaAsset(id);
  if (!asset) return false;
  const db = await getDatabase();
  if (asset.kind === 'video') {
    return Boolean(await db.collection('videos').findOne({ mediaId: id, status: 'published' }, { projection: { _id: 1 } }));
  }
  return Boolean(
    await db.collection('videos').findOne(
      { thumbnailMediaId: id, status: 'published' },
      { projection: { _id: 1 } },
    ),
  );
}

export async function deleteMediaAsset(id: string) {
  if (!/^[a-f\\d]{24}$/i.test(id)) return false;
  const asset = await getMediaAsset(id);
  if (!asset) return false;

  const db = await getDatabase();
  const [videoReference, thumbnailReference] = await Promise.all([
    db.collection('videos').findOne({ mediaId: id }, { projection: { _id: 1 } }),
    db.collection('videos').findOne({ thumbnailMediaId: id }, { projection: { _id: 1 } }),
  ]);
  if (videoReference || thumbnailReference) return false;

  const objectId = new ObjectId(id);
  const fileExists = await db.collection('media.files').findOne({ _id: objectId }, { projection: { _id: 1 } });
  if (fileExists) await getBucket(db).delete(objectId);
  await db.collection('media_assets').deleteOne({ id });
  return true;
}

export async function openMediaStream(id: string, start = 0, end?: number) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError('Media not found.', 404);
  const db = await getDatabase();
  const options = end === undefined ? { start } : { start, end };
  return getBucket(db).openDownloadStream(new ObjectId(id), options);
}

function parseRange(value: string | null, size: number) {
  if (!value) return { start: 0, end: size - 1, status: 200 as const };
  const match = value.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) throw new ApiError('Invalid byte range.', 416);

  let start: number;
  let end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) throw new ApiError('Invalid byte range.', 416);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) {
    throw new ApiError('Invalid byte range.', 416);
  }
  end = Math.min(end, size - 1);
  return { start, end, status: 206 as const };
}

export async function mediaResponse(id: string, request: Request) {
  const asset = await getMediaAsset(id);
  if (!asset) throw new ApiError('Media not found.', 404);
  if (!(await isMediaPublic(id))) await requireAdmin(request);

  const { start, end, status } = parseRange(request.headers.get('range'), asset.sizeBytes);
  const length = end - start + 1;
  const headers = new Headers({
    'Content-Type': asset.mimeType,
    'Content-Length': String(length),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline; filename="media' + (extensions[asset.mimeType] || '') + '"',
  });

  if (status === 206) {
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + asset.sizeBytes);
  }
  if (request.method === 'HEAD') return new Response(null, { status, headers });

  const stream = await openMediaStream(id, start, end + 1);
  const body = Readable.toWeb(stream) as ReadableStream;
  return new Response(body, { status, headers });
}
