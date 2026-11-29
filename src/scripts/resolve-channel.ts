import { persistBackendEnv } from '@/lib/env';
import { resolveOfficialChannel } from '@/lib/youtube/client';

try {
  const channel = await resolveOfficialChannel();
  await persistBackendEnv({
    YOUTUBE_CHANNEL_ID: channel.id,
    YOUTUBE_CHANNEL_HANDLE: 'thefuturevoiceonlinetv',
  });
  console.log(`Resolved official channel: ${channel.id} (${channel.title})`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
