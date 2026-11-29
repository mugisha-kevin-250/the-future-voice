import { hashPassword } from '@/lib/password';

async function readPassword() {
  if (process.argv[2]) return process.argv[2];
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

const password = await readPassword();
if (password.length < 12) {
  console.error('Use a password with at least 12 characters.');
  process.exitCode = 1;
} else {
  console.log(hashPassword(password));
}
