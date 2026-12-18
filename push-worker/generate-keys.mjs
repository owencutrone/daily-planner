// Makes the two VAPID keys. Run:  node generate-keys.mjs   (Node 16 or newer)
// (Or open generate-keys.html in a browser: same result, no install.)
import { generateKeyPairSync } from 'node:crypto';
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const j = privateKey.export({ format: 'jwk' });
const b = (s) => Buffer.from(s, 'base64url');
const pub = Buffer.concat([Buffer.from([4]), b(j.x), b(j.y)]).toString('base64url');
console.log('VAPID_PUBLIC  =', pub);
console.log('VAPID_PRIVATE =', j.d);
console.log('\nKeep VAPID_PRIVATE secret. Do not put it in the app or on GitHub.');
