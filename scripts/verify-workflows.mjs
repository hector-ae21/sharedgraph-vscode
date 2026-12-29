import { readdir, readFile } from 'node:fs/promises';
import { parse } from 'yaml';

const folder = new URL('../.github/workflows/', import.meta.url);
const violations = [];
const names = (await readdir(folder)).filter((name) => /\.ya?ml$/.test(name)).sort();

for (const name of names) {
  const workflow = parse(await readFile(new URL(name, folder), 'utf8'));
  if (JSON.stringify(workflow.permissions) !== '{}') {
    violations.push(`${name}: top-level permissions must be an empty mapping`);
  }
  if (typeof workflow.concurrency?.group !== 'string') {
    violations.push(`${name}: concurrency must define a group`);
  }
  for (const [jobName, job] of Object.entries(workflow.jobs)) {
    const label = `${name}:${jobName}`;
    if (!(job['timeout-minutes'] > 0)) violations.push(`${label}: timeout-minutes is required`);
    if (typeof job.permissions !== 'object') {
      violations.push(`${label}: permissions must be an explicit mapping`);
    }
    for (const step of job.steps) {
      if (step.uses && !/@[0-9a-f]{40}$/.test(step.uses)) {
        violations.push(`${label}: ${step.uses} must use a complete commit SHA`);
      }
      if (
        step.uses?.startsWith('actions/checkout@') &&
        typeof step.with?.['persist-credentials'] !== 'boolean'
      ) {
        violations.push(`${label}: checkout must set persist-credentials explicitly`);
      }
      if (/\bnpm (ci|install|i)\b(?!.*--ignore-scripts)/.test(step.run ?? '')) {
        violations.push(`${label}: npm installs must use --ignore-scripts`);
      }
    }
  }
}

if (violations.length > 0) {
  throw new Error(`Workflow policy violations:\n- ${violations.join('\n- ')}`);
}
console.log(`${names.length} workflows satisfy the policy.`);
