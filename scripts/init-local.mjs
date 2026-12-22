// First-time local setup only. Never replace an operator's configuration.
import {randomBytes} from 'node:crypto';
import {open} from 'node:fs/promises';

const file=await open('.env','wx',0o600);
try {
  const stat=await file.stat();
  if((stat.mode & 0o077)!==0 || stat.uid!==process.getuid()) throw Error('Private file permissions required');
  const secret=()=>randomBytes(32).toString('hex');
  await file.writeFile(`PG_PASSWORD=${secret()}\nNIGHTGUARD_KEY=${secret()}\n`);
} finally {
  await file.close();
}
