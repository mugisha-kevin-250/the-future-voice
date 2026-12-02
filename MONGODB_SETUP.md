# The Future Voice — Render Free + MongoDB Atlas

The production app uses MongoDB Atlas for structured records and MongoDB GridFS for uploaded video/image files. Render's filesystem is temporary, so the application does not depend on a Render persistent disk.

## 1. Create the database

1. Create an Atlas cluster and a database user with read/write access.
2. Add a Network Access entry that permits connections from Render. Render Free does not provide a fixed outbound IP, so an Atlas allowlist entry of `0.0.0.0/0` may be required. Use a strong, unique database password.
3. Copy the driver's connection string. It should begin with `mongodb+srv://`.
4. Replace the username, password, and cluster host placeholders. URL-encode special characters in the username or password.

Do not put the connection string in source code, commit it to Git, or share it in screenshots.

## 2. Add Render environment variables

In the Render Web Service, open **Environment** and add:

| Key | Value |
| --- | --- |
| `MONGODB_URI` | Your private Atlas connection string |
| `MONGODB_DB_NAME` | `kkk-kkk-1` |
| `MAX_MEDIA_STORAGE_MB` | `350` |
| `MAX_UPLOAD_MB` | `100` |
| `RUN_YOUTUBE_WORKER` | `false` |

Keep the existing YouTube and administrator secrets configured as Render environment variables. Do not add a persistent disk.

## 3. Verify the live database connection

After deployment, open:

`https://the-future-voice.onrender.com/api/health`

The endpoint performs a real MongoDB ping and returns the connected database name, the actual collection names, and whether the expected collections are present. It never returns the MongoDB URI or password. Render logs also include a `[database] MongoDB connected successfully` entry after the first successful connection.

Expected collection names may include `articles`, `media`, `assets`, `media_assets`, `videos`, and `youtube_sync_state`. The endpoint reports what Atlas actually returns; it does not create placeholder collections just to make the health report look successful.

## 4. Deploy

The repository's Render configuration uses Node, the root directory, and:

- Build: `npm install --include=dev && npm run build`
- Start: `node scripts/start-production.mjs`
- Health check: `/`

On Render Free the separate YouTube worker is disabled to reduce memory use. Use **Admin → YouTube → Sync** to refresh the channel feed manually. Enabling `RUN_YOUTUBE_WORKER=true` starts a second process and may exceed Free instance resources.

## 5. Storage behavior

- Articles and video metadata are saved in MongoDB collections.
- Uploaded video/image files use the MongoDB GridFS bucket named `media`, which stores files in `media.files` and `media.chunks`.
- The app defaults to a 100 MB per-file upload limit and a 350 MB total media quota. These values can be changed with the environment variables above, but keep them within the Atlas cluster's available storage.
- MongoDB indexes are created automatically at first successful connection.
- Render Free may sleep when idle. The next request wakes the web service; MongoDB data remains outside Render.
