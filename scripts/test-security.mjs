import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { safeURL as scriptURL, buildDraftUrl, collectDraftEntries } from './apple-newsroom-draft-utils.mjs';
const main = fs.readFileSync('main.js', 'utf8');
const attack = '<img src=x onerror=alert(1)>';
const grid = { dataset: {}, innerHTML: '' };
const area = { innerHTML: '' };
const breadcrumb = {};
let posts = [{ id: 999, date:'2026-11-30', title:attack, category:attack, emoji:attack,
  excerpt:attack, thumbImage:'javascript:alert(1)', url:'javascript:alert(1)',
  content: attack + '\n![bad](javascript:alert(1))\n[x](javascript:alert(1))\n**strong**\nhttps://example.com/?x="onmouseover="alert(1)' }];
const context = vm.createContext({console, URL, URLSearchParams, setTimeout,
  location:new URL('http://localhost/post.html?id=999'), window:{},
  document:{ getElementById:id=>({ 'blog-grid':grid, 'post-area':area, 'breadcrumb-title':breadcrumb })[id] || null,
    querySelectorAll:()=>[], querySelector:()=>null, addEventListener:()=>{} },
  fetch:async()=>({ok:true,json:async()=>({posts})}) });
vm.runInContext(main,context);
for(const value of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.example', '\\evil', 'java\nscript:x', 'http://example.com']) {
  assert.equal(context.safeURL(value),''); assert.equal(scriptURL(value),'');
}
for(const value of ['https://example.com/x?a=1&b=2', '../assets/x.png', '/post.html', 'post.html?id=1']) {
  assert.equal(context.safeURL(value),value); assert.equal(scriptURL(value),value);
}
await context.loadPosts();
assert.ok(grid.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
assert.ok(!grid.innerHTML.includes('<img'));
assert.ok(!grid.innerHTML.includes('href="javascript:'));
posts[0].thumbImage='assets/test.png'; posts[0].thumbAlt='" onerror="alert(1)';
await context.loadPosts(); assert.ok(grid.innerHTML.includes('alt="&quot; onerror=&quot;alert(1)"'));
const html = fs.readFileSync('post.html','utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
vm.runInContext(inline,context); await new Promise(resolve=>setTimeout(resolve,20));
assert.ok(area.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
assert.ok(!area.innerHTML.includes('<img'));
assert.ok(!area.innerHTML.includes('href="javascript:'));
assert.ok(area.innerHTML.includes('<strong>strong</strong>'));
assert.equal(breadcrumb.textContent,attack);
assert.match(buildDraftUrl('blog/posts/apple-newsroom-drafts/test.html'),/^https:\/\/github.com\/[^/]+\/[^/]+\/blob\//);
const entries=await collectDraftEntries();
assert.ok(entries.every(e=>e.status !== 'draft' || e.relativePath.startsWith('blog/posts/apple-newsroom-drafts/')), 'Unpublished legacy drafts must be moved before deployment');
assert.ok(!fs.existsSync('.nojekyll'));
console.log('PASS: XSS text/attributes, URL schemes, article formatting, draft isolation');

// Exercise real workflow scripts in an isolated disposable repository fixture.
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'repair540-security-'));
const root=process.cwd();
try {
  const generation=fs.readFileSync('scripts/generate-apple-newsroom-drafts.mjs','utf8')
    .replace(/^import .+;\r?\n/gm,'').replace(/main\(\)\.catch\([\s\S]*$/,'');
  const generator=vm.createContext({path,process,console,safeURL:scriptURL,getTokyoTodayIso:()=> '2026-11-30'});
  vm.runInContext(generation,generator);
  const draft=generator.buildDraftFileContent({title:attack,summary:attack,updated:'2026-11-30',url:'javascript:alert(1)'},
    {headline:attack,description:attack,datePublished:'2026-11-30',paragraphs:[]});
  assert.ok(draft.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!draft.includes('<img src=x'));
  assert.ok(!draft.includes('href="javascript:'));
  fs.mkdirSync(path.join(temp,'blog/posts/apple-newsroom-drafts'),{recursive:true});
  fs.writeFileSync(path.join(temp,'posts.json'),'{"posts":[]}');
  fs.writeFileSync(path.join(temp,'sitemap.xml'),'<urlset>\n</urlset>\n');
  const relative='blog/posts/apple-newsroom-drafts/2026-11-30-test.html';
  fs.writeFileSync(path.join(temp,relative),draft);
  const run=(script,...args)=>execFileSync(process.execPath,[path.join(root,'scripts',script),...args],{cwd:temp,encoding:'utf8'});
  run('build-apple-newsroom-drafts-index.mjs');
  run('publish-apple-newsroom-draft.mjs','--draft-title=1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(temp,'posts.json'),'utf8')).posts[0].title,attack);
  const second='blog/posts/apple-newsroom-drafts/2026-11-30-second.html';
  fs.writeFileSync(path.join(temp,second),draft.replaceAll(attack,'second'));
  run('reject-apple-newsroom-draft.mjs','--draft-title=1');
  const rejected=path.join(temp,'blog/posts/rejected/2026-11-30-second.html');
  assert.ok(fs.existsSync(rejected));
  fs.writeFileSync(rejected,fs.readFileSync(rejected,'utf8').replace(/(name="draft-rejected-date" content=")[^"]+/, '$12000-01-01'));
  run('cleanup-rejected-apple-newsroom-drafts.mjs');
  assert.ok(!fs.existsSync(rejected));
  assert.ok(fs.existsSync(path.join(temp,relative)), 'Cleanup must retain published draft');
  console.log('PASS: external text escaping, publish, reject, cleanup, index');
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
