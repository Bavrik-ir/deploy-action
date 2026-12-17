import { setTimeout as sleep } from 'node:timers/promises';

/** A newer deployment or a person can end this one; waiting longer would only run into the time limit. */
const finished = ['live', 'failed', 'cancelled', 'superseded'];

/** The server explains most refusals (quota, access) in `message`. Anything else in the body stays out of the log. */
async function reason(response, token) {
  try {
    const { message } = await response.json();
    return typeof message === 'string' ? ' ' + message.replaceAll(token, '***').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').slice(0, 300) : '';
  } catch {
    return '';
  }
}

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Bavrik may not have assigned a public URL yet.
  }
  return '';
}

function result(deployment, project) {
  const { id, status, url } = deployment ?? {};
  if (typeof id !== 'string' || !/^[\w.-]+$/.test(id) ||
      typeof status !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(status)) {
    throw new Error('Bavrik returned an invalid deployment.');
  }
  const liveProject = status === 'live' && project?.live_deployment_id === id ? project : undefined;
  return { id, status, url: publicUrl(url) || publicUrl(liveProject?.url) };
}

export async function deploy({
  token, project, apiUrl = 'https://app.bavrik.ir', wait = true,
  timeoutSeconds = 900, pollIntervalMs = 2000, onUpdate = () => {},
}) {
  if (!token || !project || ['.', '..'].includes(project)) {
    throw new Error('Provide a Bavrik API token and a valid project ID or slug.');
  }
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 2147483) {
    throw new Error('timeout-seconds must be an integer from 1 to 2147483.');
  }
  const origin = new URL(apiUrl);
  const localHttp = origin.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (!(origin.protocol === 'https:' || localHttp) || origin.href !== origin.origin + '/') {
    throw new Error('api-url must be an HTTPS origin or a local HTTP origin.');
  }

  const signal = AbortSignal.timeout(timeoutSeconds * 1000);
  const path = '/api/projects/' + encodeURIComponent(project);
  async function request(route, options) {
    let response;
    try {
      response = await fetch(new URL(route, origin), {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal,
        ...options,
      });
    } catch {
      throw new Error('Could not reach the Bavrik API.');
    }
    if (!response.ok) {
      throw new Error('Bavrik API returned HTTP ' + response.status + '.' + await reason(response, token));
    }
    return response.json();
  }

  try {
    const created = await request(path + '/deploy', { method: 'POST', body: '{}' });
    let current = result(created.deployment);
    onUpdate(current);
    while (wait && !finished.includes(current.status)) {
      await sleep(pollIntervalMs, undefined, { signal });
      const detail = await request(path);
      const deployment = detail.deployments?.find(({ id }) => id === current.id);
      if (deployment) {
        const next = result(deployment, detail.project ?? detail);
        current = { ...next, url: next.url || current.url };
        onUpdate(current);
      }
    }
    return current;
  } catch (error) {
    if (signal.aborted) throw new Error('Timed out waiting for Bavrik.');
    if (error instanceof SyntaxError) throw new Error('Bavrik returned invalid JSON.');
    throw error;
  }
}
