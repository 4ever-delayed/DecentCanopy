import test from 'node:test';
import assert from 'node:assert/strict';
import { latestRun, sweep } from '../scripts/ci-watch.mjs';

const NOW = Date.parse('2026-12-14T15:00:00Z');
const quiet = () => {};
const run = (over = {}) => ({
  id: 70, run_number: 12, run_attempt: 1, status: 'completed', conclusion: 'failure', event: 'workflow_run',
  head_sha: 'abcdef1234567', head_commit: { message: 'Refresh data' }, updated_at: '2026-12-14T14:30:00Z',
  html_url: 'https://github.com/o/r/actions/runs/70', repository: { html_url: 'https://github.com/o/r' }, ...over,
});

function fakeApi(state) {
  const calls = [];
  return {
    calls,
    workflows: async () => [
      { id: 7, name: 'Publish Canopy Site', path: '.github/workflows/publish-site.yml', state: 'active' },
      { id: 9, name: 'CI Watch', path: '.github/workflows/ci-watch.yml', state: 'active' },
    ],
    runs: async () => state.runs,
    jobs: async () => [{ id: 5, name: 'deploy', conclusion: 'failure', steps: [{ name: 'Retry deploy', conclusion: 'failure' }] }],
    jobLog: async () => state.log,
    rerun: async id => { calls.push(['rerun', id]); },
    openIssues: async () => state.issues.filter(issue => issue.state !== 'closed'),
    createIssue: async issue => {
      calls.push(['create', issue.title]);
      const created = { number: state.issues.length + 1, ...issue };
      state.issues.push(created);
      return created;
    },
    updateIssue: async (number, patch) => {
      calls.push(['update', number, patch.state || 'open']);
      Object.assign(state.issues.find(issue => issue.number === number), patch);
    },
  };
}

test('CI Watch re-runs a GitHub-side hiccup once, then keeps one issue until the workflow passes', async () => {
  const state = {
    runs: [run()],
    log: '2026-12-13T17:55:01.1Z Error: Deployment failed, try again later.\n2026-12-13T17:55:01.2Z ##[error]Deployment failed',
    issues: [],
  };
  const api = fakeApi(state);
  await sweep(api, { now: NOW, log: quiet });
  assert.deepEqual(api.calls, [['rerun', 70]]);

  state.runs = [run({ run_attempt: 2, status: 'in_progress', conclusion: null })];
  await sweep(api, { now: NOW, log: quiet });
  assert.equal(api.calls.length, 1, 'waits for the re-run to finish');

  state.runs = [run({ run_attempt: 2 })];
  await sweep(api, { now: NOW, log: quiet });
  await sweep(api, { now: NOW, log: quiet });
  assert.deepEqual(api.calls.slice(1), [['create', 'CI failing: Publish Canopy Site']], 'one issue, no second re-run');
  assert.match(state.issues[0].body, /`deploy → Retry deploy`/);
  assert.match(state.issues[0].body, /\nError: Deployment failed, try again later\./);

  state.runs = [run({ id: 71, run_number: 13, conclusion: 'success' }), ...state.runs];
  await sweep(api, { now: NOW, log: quiet });
  assert.deepEqual(api.calls.at(-1), ['update', 1, 'closed']);
  assert.match(state.issues[0].body, /Passing again in \[run #13\]/);
});

test('CI Watch reports a real main failure at once and ignores pull-request, cancelled and skipped runs', async () => {
  const failing = run({ event: 'push' });
  const state = {
    runs: [run({ id: 80, event: 'pull_request', conclusion: 'success' }), run({ id: 81, conclusion: 'cancelled' }), run({ id: 82, conclusion: 'skipped' }), failing],
    log: 'AssertionError [ERR_ASSERTION]: dlang\n##[error]Process completed with exit code 1.\nCleaning up orphan processes',
    issues: [],
  };
  assert.equal(latestRun(state.runs), failing);
  const api = fakeApi(state);
  await sweep(api, { now: NOW, log: quiet });
  assert.deepEqual(api.calls, [['create', 'CI failing: Publish Canopy Site']]);
  assert.match(state.issues[0].body, /AssertionError \[ERR_ASSERTION\]: dlang\n##\[error\]Process completed/);
  assert.doesNotMatch(state.issues[0].body, /orphan/);
});
