import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const dir=process.argv[2];
assert.ok(dir, 'Usage: node scripts/test-public-output.mjs _site');
for(const file of ['README.md','README.html','AGENTS.md','analytics-reporting.md','scripts','blog/posts/README.md','blog/posts/README.html','blog/posts/apple-newsroom-state.json','blog/posts/apple-newsroom-drafts','blog/posts/index-drafts.html','blog/posts/rejected']) {
  assert.ok(!fs.existsSync(path.join(dir,file)), 'Private file in build: '+file);
}
for(const file of ['index.html','blog.html','post.html','contact.html','main.js','style.css','posts.json','robots.txt','sitemap.xml','95db14e71d4ba13ae7cd8f97ac8979a8.txt',...JSON.parse(fs.readFileSync('posts.json','utf8')).posts.map(p=>p.url).filter(Boolean)]) {
  assert.ok(fs.existsSync(path.join(dir,file)), 'Missing public file: '+file);
}
console.log('PASS: Jekyll output excludes private files and preserves public pages');
