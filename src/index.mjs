import { appendFile } from 'node:fs/promises';
import { deploy } from './deploy.mjs';

const input = (name) => process.env['INPUT_' + name.toUpperCase()]?.trim();

let latest;
let failure;
try {
  const wait = input('wait') ?? 'true';
  if (!['true', 'false'].includes(wait)) throw new Error('wait must be true or false.');
  await deploy({
    token: input('token'),
    project: input('project'),
    apiUrl: input('api-url'),
    wait: wait === 'true',
    timeoutSeconds: Number(input('timeout-seconds') ?? '900'),
    onUpdate: (deployment) => { latest = deployment; },
  });
  if (latest.status === 'failed') failure = 'Bavrik deployment failed.';
  else if (['cancelled', 'superseded'].includes(latest.status)) failure = 'Bavrik deployment was ' + latest.status + '.';
} catch (error) {
  failure = error.message;
}

try {
  if (latest && process.env.GITHUB_OUTPUT) {
    const { id, status, url } = latest;
    await appendFile(process.env.GITHUB_OUTPUT, `deployment-id=${id}\nstatus=${status}\nurl=${url}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const code = (value) => '<code>' + value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</code>';
    const summary = ['## Deploy on Bavrik', ''];
    if (latest) {
      summary.push('- Deployment ID ' + code(latest.id), '- Status ' + code(latest.status));
      if (latest.url) summary.push('- URL ' + code(latest.url));
    }
    if (failure) summary.push('', code(failure));
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
  }
} catch {
  failure ??= 'Could not write GitHub Actions outputs or summary.';
}

if (failure) {
  console.error('::error::' + failure.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'));
  process.exitCode = 1;
}
