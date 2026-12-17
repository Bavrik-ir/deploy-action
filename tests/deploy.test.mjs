import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { deploy } from '../src/deploy.mjs';

async function mock(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return { token: 'mock-token', project: 'p1', apiUrl: 'http://127.0.0.1:' + server.address().port, pollIntervalMs: 1 };
}

test('posts once and polls the deployment it created', async (t) => {
  const seen = [];
  const options = await mock(t, async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen.push([req.method, req.url, req.headers.authorization, body]);
    const deployment = { id: 'd1', status: 'live', url: 'https://example.com/' };
    res.end(JSON.stringify(req.method === 'POST'
      ? { deployment: { id: 'd1', status: 'queued' } }
      : { deployments: [{ id: 'older', status: 'live' }, deployment] }));
  });
  assert.deepEqual(await deploy(options), { id: 'd1', status: 'live', url: 'https://example.com/' });
  assert.deepEqual(seen, [
    ['POST', '/api/projects/p1/deploy', 'Bearer mock-token', '{}'],
    ['GET', '/api/projects/p1', 'Bearer mock-token', ''],
  ]);
});

test('returns immediately with wait disabled', async (t) => {
  const methods = [];
  const options = await mock(t, (req, res) => {
    methods.push(req.method);
    res.end('{"deployment":{"id":"d1","status":"queued"}}');
  });
  assert.deepEqual(await deploy({ ...options, wait: false }), { id: 'd1', status: 'queued', url: '' });
  assert.deepEqual(methods, ['POST']);
});

test('enforces a deadline on a hung API', async (t) => {
  const options = await mock(t, () => {});
  await assert.rejects(deploy({ ...options, timeoutSeconds: 1 }), /Timed out/);
});

test('stops when a newer deployment replaces this one', async (t) => {
  const options = await mock(t, (req, res) => res.end(JSON.stringify(req.method === 'POST'
    ? { deployment: { id: 'd1', status: 'queued' } }
    : { deployments: [{ id: 'd1', status: 'superseded' }] })));
  assert.equal((await deploy({ ...options, timeoutSeconds: 5 })).status, 'superseded');
});

test('shows the reason Bavrik gives, without the token', async (t) => {
  const options = await mock(t, (_req, res) => {
    res.writeHead(402).end(JSON.stringify({ error: 'quota', message: 'Limit reached for mock-token' }));
  });
  await assert.rejects(deploy(options), { message: 'Bavrik API returned HTTP 402. Limit reached for ***' });
});

test('keeps an API error body out of logs', async (t) => {
  const options = await mock(t, (_req, res) => {
    res.writeHead(403).end('mock-token');
  });
  await assert.rejects(deploy(options), { message: 'Bavrik API returned HTTP 403.' });
});

test('writes GitHub outputs and the summary on deployment failure', async (t) => {
  const options = await mock(t, (_req, res) => {
    res.end('{"deployment":{"id":"d1","status":"failed"}}');
  });
  const dir = await mkdtemp(join(tmpdir(), 'deploy-action-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, 'output');
  const summary = join(dir, 'summary');
  await assert.rejects(promisify(execFile)(process.execPath, ['src/index.mjs'], {
    env: {
      ...process.env,
      INPUT_TOKEN: options.token,
      INPUT_PROJECT: options.project,
      'INPUT_API-URL': options.apiUrl,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
    },
  }), { code: 1 });
  assert.equal(await readFile(output, 'utf8'), 'deployment-id=d1\nstatus=failed\nurl=\n');
  assert.match(await readFile(summary, 'utf8'), /Bavrik deployment failed/);
});
