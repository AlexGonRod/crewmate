// A `pi` stand-in for the harness integration test: it behaves like
// `pi --print`, reads the brief from stdin and writes the role's report.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
let stdin = '';
for await (const chunk of process.stdin) {
  stdin += chunk;
}

if (!args.includes('--print')) {
  console.error('pi stub: expected --print in argv');
  process.exit(3);
}
if (args.some((arg) => arg.includes('crew.brief/v1'))) {
  console.error('pi stub: the brief must not travel in argv');
  process.exit(3);
}
if (!stdin.startsWith('---') || !stdin.includes('crew.brief/v1')) {
  console.error('pi stub: the brief did not arrive on stdin');
  process.exit(3);
}

const role = process.env.CREW_ROLE ?? 'developer';
const worktree = process.env.CREW_WORKTREE;
const reportPath = process.env.CREW_REPORT_PATH;
if (!worktree || !reportPath) {
  console.error('pi stub: missing CREW_WORKTREE or CREW_REPORT_PATH');
  process.exit(3);
}
writeFileSync(path.join(worktree, `pi-stdin-${role}.txt`), stdin);

const base = {
  task_id: process.env.CREW_TASK_ID,
  run_id: process.env.CREW_RUN_ID,
};
mkdirSync(path.dirname(reportPath), { recursive: true });
if (role === 'tester') {
  writeFileSync(
    reportPath,
    JSON.stringify({
      schema: 'crew.report/v3',
      ...base,
      methodology: process.env.CREW_METHODOLOGY ?? 'free',
      role: 'tester',
      review_iteration: Number(process.env.CREW_REVIEW_ITERATION ?? '0'),
      status: 'done',
      summary: 'pi stub approved the change',
      verdict: 'approve',
      acceptance: [],
      tests: [],
      findings: [],
    }),
  );
} else {
  writeFileSync(path.join(worktree, 'PI_AGENT_OUTPUT.txt'), 'pi stub success\n');
  writeFileSync(
    reportPath,
    JSON.stringify({
      schema: 'crew.report/v1',
      ...base,
      status: 'done',
      summary: 'pi stub completed the task',
      tests: [{ command: 'pi-stub-test', status: 'passed' }],
    }),
  );
}
