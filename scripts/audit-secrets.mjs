// Read all reachable historical blobs. Print locations/types, never values.
import { execFileSync } from 'node:child_process';
const git = args => execFileSync('git', args, { maxBuffer: 256 * 1024 * 1024 });
const objects = git(['rev-list', '--objects', '--all']).toString().trim().split('\n');
const rules = [
  ['LINE user/group ID', /\b[UCR][0-9a-f]{32}\b/i],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['credential literal', /(?:token|secret|api[_-]?key|LINE_USER_ID)\s*[=:]\s*["'][A-Za-z0-9+/_=-]{25,}["']/i],
  ['LINE long token candidate', /[A-Za-z0-9+/]{100,}={0,2}/]
];
let blobs = 0; const findings = [];
for (const object of objects) {
  const [sha, ...parts] = object.split(' '); const file = parts.join(' ');
  if (!/\.(?:mjs|js|json|html|md|ya?ml|txt|env|sh)$|(?:^|\/)\.env(?:\.|$)/i.test(file)) continue;
  const body = git(['cat-file', 'blob', sha]).toString('utf8'); blobs++;
  body.split('\n').forEach((line, i) => {
    // Embedded image payloads are public assets, not credentials.
    if (/data:image\//.test(line)) return;
    for (const [type, pattern] of rules) if (pattern.test(line)) findings.push({file, blob:sha, line:i+1, type});
  });
}
console.log(JSON.stringify({commits:Number(git(['rev-list','--all','--count']).toString()), blobs, findings}, null, 2));
