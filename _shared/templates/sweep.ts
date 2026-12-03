/**
 * TEMPLATE — nobetci/_shared/templates/sweep.ts → <hub>/<test_dir>/lib/support/sweep.ts
 * Leftover test data cleaner (test-standards §7 rule 9). `npm run sweep` → only lists (dry run);
 * `npm run sweep -- --apply` → deletes.
 *
 * Why: scenarios delete their own records in teardown, but when a run is cut short (CI timeout, Ctrl+C, a crashed
 * worker) teardown does not run and records with the `test-<runId>-…` prefix stay in the environment. Resetting the
 * whole environment is forbidden (rule 8), so leftovers are found and deleted only by this hub's prefix and an age limit.
 *
 * Safety:
 *  - Only records matching HUB.prefix are candidates; no other record is touched.
 *  - Records younger than HUB.minAgeMinutes are skipped (they may belong to a run in progress).
 *    A record with an unknown creation time is a candidate only with `--no-age`.
 *  - Nothing is done when the environment name or address contains "prod".
 *  - The result is written to reports/sweep.json (record ids and labels; no secrets).
 *
 * The only hub-specific part is HUB.cleaners: for every record type (order, product, customer…) a `find` and a
 * `remove` written with the hub's existing service / test-db helpers. Deletion order is the REVERSE of the entities.md
 * relations (order first, then product, customer last) — the list is written in that order.
 */
import fs from 'node:fs';
import path from 'node:path';

export type LeftoverRecord = {
  /** Id the delete call uses (id, IBAN, …). */
  id: string;
  /** Human-readable field searched for the prefix (title, SKU, e-mail, externalRef …). */
  label: string;
  created?: Date;
};

export type Cleaner = {
  name: string;
  find(): Promise<LeftoverRecord[]>;
  remove(record: LeftoverRecord): Promise<void>;
};

const HUB = {
  /** test-standards §4.7: unique fields are generated as `test-${runId}-${nanoid(8)}`. */
  prefix: /^test-/i, // also matches TEST-… for fields that must be upper case (SKU)
  minAgeMinutes: 120,
  /** In deletion order: dependent records first. Example:
   *  { name: 'order', find: () => testDb.orders(), remove: (r) => testDb.deleteOrder(r.id) }, */
  cleaners: [] as Cleaner[],
};

function isProd(): boolean {
  const name = process.env.TEST_ENV ?? 'test';
  const url = process.env.API_BASE_URL ?? process.env.TEST_ENV_BASE_URL ?? '';
  return /prod/i.test(name) || /prod/i.test(url);
}

export async function sweep(
  args: string[] = process.argv.slice(2),
  cleaners: Cleaner[] = HUB.cleaners,
): Promise<number> {
  const apply = args.includes('--apply');
  const noAge = args.includes('--no-age');
  if (isProd()) {
    console.error('The environment looks like prod — sweep did not run.');
    return 2;
  }
  const cutoff = Date.now() - HUB.minAgeMinutes * 60_000;
  const report: { at: string; apply: boolean; types: Record<string, { candidates: number; deleted: number; errors: string[] }> } =
    { at: new Date().toISOString(), apply, types: {} };

  for (const c of cleaners) {
    const candidates = (await c.find()).filter((r) =>
      HUB.prefix.test(r.label) && (r.created ? r.created.getTime() < cutoff : noAge));
    const result = { candidates: candidates.length, deleted: 0, errors: [] as string[] };
    for (const r of candidates) {
      console.log(`${apply ? 'delete' : 'candidate'}  ${c.name}  ${r.id}  ${r.label}`);
      if (!apply) continue;
      try {
        await c.remove(r);
        result.deleted++;
      } catch (e) {
        result.errors.push(`${r.id}: ${(e as Error).message.split('\n')[0]}`);
      }
    }
    report.types[c.name] = result;
  }

  const out = path.resolve(process.cwd(), 'reports');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'sweep.json'), JSON.stringify(report, null, 2));
  const total = Object.values(report.types).reduce((a, s) => a + s.candidates, 0);
  console.log(apply
    ? `\n${total} candidates, ${Object.values(report.types).reduce((a, s) => a + s.deleted, 0)} deleted (reports/sweep.json).`
    : `\n${total} candidates found. To delete: npm run sweep -- --apply`);
  return Object.values(report.types).some((s) => s.errors.length) ? 1 : 0;
}

// `npx tsx lib/support/sweep.ts` or package.json: "sweep": "tsx lib/support/sweep.ts"
if (process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join('support', 'sweep.ts'))) {
  sweep().then((code) => process.exit(code));
}
