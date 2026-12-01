import '@/lib/env';
import { syncIntervalMs } from '@/lib/env';
import { ApiError } from '@/lib/api';
import { countYoutubeVideos } from '@/lib/repository';
import { runYoutubeSync } from '@/lib/youtube/sync';

let running = false;
let stopped = false;

async function tick() {
  if (running || stopped) return;
  running = true;
  try {
    const existingVideos = await countYoutubeVideos();
    const mode = existingVideos === 0 ? 'full' : 'recent';
    const result = await runYoutubeSync(mode);
    console.log(
      `[${new Date().toISOString()}] YouTube sync complete: ${result.videosAdded} added, ${result.videosUpdated} updated.`,
    );
  } catch (error) {
    // A web request or another worker may already own the shared disk lock.
    // This is normal coordination, not a worker failure; retry on the next tick.
    if (error instanceof ApiError && error.status === 409) {
      console.log(
        `[${new Date().toISOString()}] YouTube sync skipped: another synchronization is already running.`,
      );
    } else {
      console.error(
        `[${new Date().toISOString()}] YouTube sync failed:`,
        error instanceof Error ? error.message : error,
      );
    }
  } finally {
    running = false;
  }
}

const timer = setInterval(() => {
  void tick();
}, syncIntervalMs());

function stop() {
  stopped = true;
  clearInterval(timer);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

void tick();
