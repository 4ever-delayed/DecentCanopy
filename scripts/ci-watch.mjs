// Credit-free CI watcher, run hourly by .github/workflows/ci-watch.yml. For each workflow it reads the
// latest finished run on main (pull-request runs report on their own PRs):
//   · a GitHub-side hiccup (Pages "try again later", timeouts, 5xx, network resets) is re-run once;
//   · any other failure opens or refreshes one "CI failing: <workflow>" issue with the failing step and log;
//   · the next green run closes that issue.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import githubApi from './githubApi.js';

const BRANCH = 'main';
const LABEL = 'ci-watch';
const FAILED = new Set(['failure', 'timed_out', 'startup_failure']);
const NO_VERDICT = new Set(['cancelled', 'skipped', 'neutral', 'action_required', 'stale']);
const PR_EVENTS = new Set(['pull_request', 'pull_request_target']);
const TRANSIENT = /try again later|timeout reached|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket hang up|bad gateway|service unavailable|gateway time-?out|secondary rate limit|rate limit exceeded/i;
const HOUR = 3600e3;
const RERUN_WITHIN = 24 * HOUR;
const REPORT_WITHIN = 14 * 24 * HOUR;

export function latestRun(runs) {
  for (const run of runs) {
    if (PR_EVENTS.has(run.event)) continue;
    if (run.status !== 'completed') {
      if (run.run_attempt > 1) return null;
      continue;
    }
    if (!NO_VERDICT.has(run.conclusion)) return run;
  }
  return null;
}

// The lines leading up to the first ##[error] hold the useful failure (test name, expected vs actual).
export function excerpt(log, lines = 40) {
  const rows = String(log || '').split(/\r?\n/)
    .map(line => line.replace(/^\d{4}-\d\d-\d\dT\S+Z /, '').replace(/\x1b\[[0-9;]*m/g, '').slice(0, 300));
  const error = rows.findIndex(line => line.startsWith('##[error]'));
  const end = error < 0 ? rows.length : error + 1;
  return rows.slice(Math.max(0, end - lines), end).join('\n').trim();
}

const runMarker = run => `<!-- run:${run.id}:${run.run_attempt} -->`;

export function issueBody(workflow, run, failed, log) {
  const text = excerpt(log);
  const subject = String(run.head_commit?.message || '').split('\n')[0];
  const attempt = run.run_attempt > 1 ? ` · attempt ${run.run_attempt}` : '';
  return [
    `<!-- ci-watch:${workflow.id} -->`,
    runMarker(run),
    `**${workflow.name}** is failing on \`${BRANCH}\`.`,
    '',
    `- Run: [#${run.run_number}${attempt}](${run.html_url}) · ${run.event} · ${run.updated_at.replace('T', ' ').replace(/:\d\dZ$/, ' UTC')}`,
    `- Commit: [\`${run.head_sha.slice(0, 7)}\`](${run.repository?.html_url}/commit/${run.head_sha}) ${subject}`,
    failed.length
      ? `- Failed: ${failed.map(step => `\`${step}\``).join(', ')}`
      : `- Failed: ${run.conclusion.replace('_', ' ')} before any job ran; the run page shows GitHub's reason`,
    ...(text ? ['', '````text', text, '````'] : []),
    '',
    'CI Watch refreshes this issue hourly and closes it when the workflow passes again. GitHub-side hiccups are re-run once before an issue opens.',
  ].join('\n');
}

async function watch(api, workflow, issue, now, log) {
  const run = latestRun(await api.runs(workflow.id));
  if (!run) return;
  if (run.conclusion === 'success') {
    if (!issue) return;
    await api.updateIssue(issue.number, {
      state: 'closed',
      state_reason: 'completed',
      body: `${issue.body}\n\n✅ Passing again in [run #${run.run_number}](${run.html_url}).`,
    });
    return log(`${workflow.name}: passing again, closed #${issue.number}`);
  }
  if (!FAILED.has(run.conclusion) || issue?.body?.includes(runMarker(run))) return;
  const age = now - Date.parse(run.updated_at);
  const jobs = run.conclusion === 'startup_failure' ? [] : (await api.jobs(run.id)).filter(job => FAILED.has(job.conclusion));
  const failed = jobs.flatMap(job => (job.steps || [])
    .filter(step => FAILED.has(step.conclusion)).map(step => `${job.name} → ${step.name}`));
  const text = jobs.length ? await api.jobLog(jobs[0].id).catch(() => '') : '';
  if (jobs.length && run.run_attempt === 1 && age < RERUN_WITHIN
    && (run.conclusion === 'timed_out' || TRANSIENT.test(excerpt(text)))) {
    await api.rerun(run.id);
    return log(`${workflow.name}: GitHub-side hiccup in run #${run.run_number}, re-running its failed jobs once`);
  }
  const body = issueBody(workflow, run, failed, text);
  if (issue) {
    await api.updateIssue(issue.number, { body });
    return log(`${workflow.name}: still failing, refreshed #${issue.number}`);
  }
  if (age > REPORT_WITHIN) return;
  const created = await api.createIssue({ title: `CI failing: ${workflow.name}`, body, labels: [LABEL] });
  log(`${workflow.name}: failing, opened #${created.number}`);
}

export async function sweep(api, { now = Date.now(), log = console.log } = {}) {
  const open = new Map();
  for (const issue of await api.openIssues()) {
    const id = /<!-- ci-watch:(\d+) -->/.exec(issue.body || '')?.[1];
    if (id) open.set(id, issue);
  }
  let checked = 0;
  for (const workflow of await api.workflows()) {
    if (workflow.state !== 'active' || !workflow.path.startsWith('.github/workflows/')
      || workflow.path.endsWith('/ci-watch.yml')) continue;
    checked += 1;
    try {
      await watch(api, workflow, open.get(String(workflow.id)), now, log);
    } catch (error) {
      log(`::warning::${workflow.name}: ${error.message}`);
    }
  }
  return checked;
}

export function githubActions({ owner, repo }) {
  const { githubRequest } = githubApi;
  const base = `/repos/${owner}/${repo}`;
  const json = { 'Content-Type': 'application/json' };
  const raw = (route, init = {}) => fetch(`https://api.github.com${base}${route}`, {
    ...init,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
  });
  return {
    workflows: async () => (await githubRequest(`${base}/actions/workflows?per_page=100`)).workflows,
    runs: async id => (await githubRequest(`${base}/actions/workflows/${id}/runs?branch=${BRANCH}&per_page=20&exclude_pull_requests=true`)).workflow_runs,
    jobs: async id => (await githubRequest(`${base}/actions/runs/${id}/jobs?per_page=100`)).jobs,
    jobLog: async id => {
      const response = await raw(`/actions/jobs/${id}/logs`);
      return response.ok ? response.text() : '';
    },
    rerun: async id => {
      const response = await raw(`/actions/runs/${id}/rerun-failed-jobs`, { method: 'POST' });
      if (!response.ok) throw new Error(`re-run failed (${response.status}): ${await response.text()}`);
    },
    openIssues: async () => (await githubRequest(`${base}/issues?labels=${LABEL}&state=open&per_page=100`))
      .filter(issue => !issue.pull_request),
    createIssue: issue => githubRequest(`${base}/issues`, { method: 'POST', headers: json, body: JSON.stringify(issue) }),
    updateIssue: (number, patch) => githubRequest(`${base}/issues/${number}`, { method: 'PATCH', headers: json, body: JSON.stringify(patch) }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const notes = [];
  const note = line => { console.log(line); notes.push(line.replace(/^::warning::/, '⚠️ ')); };
  try {
    const checked = await sweep(githubActions(githubApi.repositoryCoordinates()), { log: note });
    if (!notes.length) note(`✅ ${checked} workflows checked on ${BRANCH} · nothing failing`);
  } catch (error) {
    note(`::warning::CI Watch could not finish this sweep: ${error.message}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### CI Watch\n${notes.map(line => `- ${line}`).join('\n')}\n`);
  }
}
