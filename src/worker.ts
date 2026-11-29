import '@/lib/env';
import { syncIntervalMs } from '@/lib/env';
import { runYoutubeSync } from '@/lib/youtube/sync';

let running = false;
let stopped = false;

async function tick() {
  if (running || stopped) return;
  running = true;
  try {
    const result = await runYoutubeSync('recent');
    console.log(
      `[${new Date().toISOString()}] YouTube sync complete: ${result.videosAdded} added, ${result.videosUpdated} updated.`,
    );
  } catch (error) {
    console.error(
      `[${new Date().toISOString()}] YouTube sync failed:`,
      error instanceof Error ? error.message : error,
    );
  } finally {
    running = false;
  }
}

const timer = setInterval(() => {
  void tick();
}, syncIntervalMs());
timer.unref();

function stop() {
  stopped = true;
  clearInterval(timer);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

void tick();
