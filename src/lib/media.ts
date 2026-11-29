import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, stat, unlink } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import busboy from 'busboy';
import { randomUUID } from 'node:crypto';

import { ApiError } from './api';
import { requireAdmin } from './auth';
import { getDatabase, nowIso } from './db';
import { maxUploadBytes, uploadDirectory } from './env';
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

export async function parseUploads(request: Request): Promise<SavedUpload> {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    throw new ApiError('Expected a multipart upload.', 415);
  }
  if (!request.body) throw new ApiError('The upload body is empty.', 400);

  await mkdir(uploadDirectory(), { recursive: true });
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
  const writtenPaths: string[] = [];
  const activeFiles = new Set<Readable>();
  const seenFileFields = new Set<string>();
  const pending: Promise<void>[] = [];
  let settled = false;
  let finishedParsing = false;

  const result = new Promise<SavedUpload>((resolve, reject) => {
    const cleanup = () => Promise.all(writtenPaths.map((file) => unlink(file).catch(() => undefined)));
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
        fail(new ApiError('A form field is too large.'));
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
        fail(new ApiError(`Only one ${field} file is allowed.`));
        return;
      }
      seenFileFields.add(field);
      if (!extensions[info.mimeType]) {
        file.resume();
        fail(new ApiError(`Unsupported ${field} file type: ${info.mimeType || 'unknown'}.`));
        return;
      }

      activeFiles.add(file);
      const task = (async () => {
        const id = randomUUID();
        const filename = `${id}${extensions[info.mimeType]}`;
        const destination = path.join(
          /* turbopackIgnore: true */ uploadDirectory(),
          filename,
        );
        const kind = field === 'video' ? 'video' : 'image';
        let size = 0;
        const writeStream = createWriteStream(destination, { flags: 'wx' });
        writtenPaths.push(destination);
        file.on('data', (chunk: Buffer) => {
          size += chunk.length;
        });
        await pipeline(file, writeStream);
        activeFiles.delete(file);

        if ((file as typeof file & { truncated?: boolean }).truncated) {
          throw new ApiError(`The ${field} file exceeds the upload size limit.`);
        }

        files[field] = {
          id,
          kind,
          originalName: String(info.filename || filename).slice(0, 255),
          mimeType: info.mimeType,
          sizeBytes: size,
          storedPath: destination,
          createdAt: nowIso(),
        };
      })().catch((error: unknown) => {
        activeFiles.delete(file);
        fail(error);
      });
      pending.push(task);
    });

    parser.on('filesLimit', () => fail(new ApiError('Only one video and one thumbnail may be uploaded.')));
    parser.on('fieldsLimit', () => fail(new ApiError('Too many form fields.')));
    parser.on('partsLimit', () => fail(new ApiError('Too many upload parts.')));
    parser.on('error', fail);
    parser.on('close', () => {
      if (!settled && !finishedParsing) {
        fail(new ApiError('The upload ended before all files were received.'));
      }
    });

    parser.on('finish', () => {
      finishedParsing = true;
      void Promise.all(pending)
        .then(() => {
          if (settled) return;
          try {
            const database = getDatabase();
            database.exec('BEGIN');
            try {
              for (const asset of Object.values(files)) {
                if (!asset) continue;
                database
                  .prepare(
                    `INSERT INTO media_assets (id, kind, original_name, mime_type, size_bytes, stored_path, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                  )
                  .run(
                    asset.id,
                    asset.kind,
                    asset.originalName,
                    asset.mimeType,
                    asset.sizeBytes,
                    asset.storedPath,
                    asset.createdAt,
                  );
              }
              database.exec('COMMIT');
            } catch (error) {
              database.exec('ROLLBACK');
              throw error;
            }
            settled = true;
            resolve({ fields, files });
          } catch (error) {
            fail(error);
          }
        })
        .catch(fail);
    });
  });

  const source = Readable.from(request.body as unknown as AsyncIterable<Uint8Array>);
  source.on('error', (error) => parser.destroy(error));
  source.pipe(parser);
  return result;
}

export function getMediaAsset(id: string) {
  const row = getDatabase().prepare('SELECT * FROM media_assets WHERE id = ?').get(id) as
    | (Omit<MediaAsset, 'originalName' | 'mimeType' | 'sizeBytes' | 'storedPath' | 'createdAt'> & {
        original_name: string;
        mime_type: string;
        size_bytes: number;
        stored_path: string;
        created_at: string;
      })
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storedPath: row.stored_path,
    createdAt: row.created_at,
  } satisfies MediaAsset;
}

export function isMediaPublic(id: string) {
  const asset = getMediaAsset(id);
  if (!asset) return false;
  const database = getDatabase();
  if (asset.kind === 'video') {
    return Boolean(
      database
        .prepare("SELECT id FROM videos WHERE media_id = ? AND status = 'published' LIMIT 1")
        .get(id),
    );
  }
  return Boolean(
    database
      .prepare("SELECT id FROM videos WHERE thumbnail_media_id = ? AND status = 'published' LIMIT 1")
      .get(id),
  );
}

function resolveMediaPath(asset: MediaAsset) {
  const root = uploadDirectory();
  const resolved = path.resolve(asset.storedPath);
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new ApiError('Stored media path is invalid.', 500);
  }
  return resolved;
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
  const asset = getMediaAsset(id);
  if (!asset) throw new ApiError('Media not found.', 404);
  if (!isMediaPublic(id)) await requireAdmin(request);

  const filePath = resolveMediaPath(asset);
  const fileStat = await stat(filePath);
  if (!fileStat.isFile()) throw new ApiError('Media not found.', 404);

  const { start, end, status } = parseRange(request.headers.get('range'), fileStat.size);
  const length = end - start + 1;
  const headers = new Headers({
    'Content-Type': asset.mimeType,
    'Content-Length': String(length),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `inline; filename="media${extensions[asset.mimeType] || ''}"`,
  });

  if (status === 206) {
    headers.set('Content-Range', `bytes ${start}-${end}/${fileStat.size}`);
  }

  if (request.method === 'HEAD') return new Response(null, { status, headers });

  const stream = createReadStream(filePath, { start, end });
  const body = Readable.toWeb(stream) as ReadableStream;
  return new Response(body, { status, headers });
}
