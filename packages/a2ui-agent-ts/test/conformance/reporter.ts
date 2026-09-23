/*
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type {CaseResult} from './types.js';

export interface ReportSummary {
  suite: string;
  total: number;
  pass: number;
  fail: number;
  skip: number;
  results: CaseResult[];
}

/**
 * Build a summary from a list of case results.
 */
export function summarize(suite: string, results: CaseResult[]): ReportSummary {
  return {
    suite,
    total: results.length,
    pass: results.filter(r => r.status === 'pass').length,
    fail: results.filter(r => r.status === 'fail').length,
    skip: results.filter(r => r.status === 'skip').length,
    results,
  };
}

/**
 * Render a human-readable report to the console.
 *
 * Emits one line per case: `PASS` / `FAIL` / `SKIP` plus the case name and,
 * for failures / skips, the reason. Returns true when there are no failures.
 */
export function printReport(summary: ReportSummary): boolean {
  const {suite, pass, fail, skip, results} = summary;
  for (const r of results) {
    const marker = r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : 'SKIP';
    const suffix =
      r.status === 'fail' ? ` — ${r.detail}` : r.status === 'skip' ? ` — ${r.reason ?? ''}` : '';

    console.log(`  [${marker}] ${r.name}${suffix}`);
  }

  console.log(`\n[${suite}] ${pass} passed, ${fail} failed, ${skip} skipped (of ${summary.total})`);
  return fail === 0;
}

/**
 * Emit a machine-readable JSON report (for CI consumption) to stdout.
 */
export function printJsonReport(summary: ReportSummary): void {
  console.log(JSON.stringify(summary, null, 2));
}
