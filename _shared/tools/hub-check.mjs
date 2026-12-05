#!/usr/bin/env node
/**
 * Hub check — statically scans a test hub against the Nöbetçi standards (changes nothing, runs no tests, no
 * network). The hub-audit skill runs it and adds the checks that need judgement.
 *
 *   node hub-check.mjs <hub> [--json report.json] [--quarantine-days 14]
 *
 * Exit code: 0 no errors, 1 at least one "error" finding, 2 usage error.
 * No dependencies (Node 20+). Only the subset of projects.yaml this tool needs is read; for full schema validation
 * use tools/validate-projects.py.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GHERKIN } from './gherkin-keys.mjs';
import { STRUCTURAL_BUDGET, locatorProfile } from './locator-profile.mjs';

const args = process.argv.slice(2);
const hub = args[0] && !args[0].startsWith('--') ? resolve(args[0]) : null;
const opt = (n, d) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : d);
if (!hub || !existsSync(join(hub, 'projects.yaml'))) {
  console.error('Usage: node hub-check.mjs <hub> [--json report.json] [--quarantine-days 14]  (projects.yaml must be in the hub root)');
  process.exit(2);
}
const QUARANTINE_DAYS = Number(opt('--quarantine-days', 14));
const SKILLS = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const findings = [];
const quarantined = [];
/** severity: error | warning | info */
const finding = (severity, rule, message, place = '', suggestion = '') => findings.push({ severity, rule, message, place, suggestion });

const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const filesUnder = (root, exts) => {
  if (!existsSync(root)) return [];
  return readdirSync(root).flatMap((name) => {
    const p = join(root, name);
    if (['node_modules', '.features-gen', 'test-results', 'playwright-report', 'reports', '.auth', '.git'].includes(name)) return [];
    return statSync(p).isDirectory() ? filesUnder(p, exts) : exts.some((e) => p.endsWith(e)) ? [p] : [];
  });
};
const rel = (p) => relative(hub, p).split('\\').join('/');

// ---------- projects.yaml (simple read) ----------
function readProjects(text) {
  const projects = [];
  let version = null;
  let cur = null;
  for (const line of text.split('\n')) {
    const s = line.replace(/\s+#.*$/, '');
    let m;
    if ((m = s.match(/^ai_qa_skills_version:\s*["']?([\d.]+)/))) version = m[1];
    if ((m = s.match(/^\s*-\s+name:\s*(.+)$/))) {
      cur = { name: m[1].trim() };
      projects.push(cur);
    } else if (cur && (m = s.match(/^\s{2,}([a-z_]+):\s*(.+)$/))) {
      cur[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return { projects, version };
}
const { projects, version: hubVersion } = readProjects(read(join(hub, 'projects.yaml')));
const skillsVersion = existsSync(join(SKILLS, 'VERSION')) ? read(join(SKILLS, 'VERSION')).trim() : null;

if (!read(join(hub, 'projects.yaml')).includes('yaml-language-server: $schema=')) {
  finding('info', 'scaffold-bootstrap: projects.yaml schema', 'projects.yaml has no schema header; the editor does not validate its fields', 'projects.yaml',
    'First line: # yaml-language-server: $schema=<nobetci>/_shared/schemas/projects.schema.json');
}
const compare = (a, b) => a.split('.').map(Number).reduce((r, x, i) => r || x - (b.split('.').map(Number)[i] ?? 0), 0);
if (!hubVersion) {
  finding('warning', 'scaffold-bootstrap: version upgrade', 'ai_qa_skills_version missing — the hub was set up before 0.7.0', 'projects.yaml',
    'Check every "Hub impact" item in CHANGELOG.md, then write the version');
} else if (skillsVersion && compare(hubVersion, skillsVersion) < 0) {
  finding('warning', 'scaffold-bootstrap: version upgrade', `Hub set up with ${hubVersion}, skills are ${skillsVersion}`, 'projects.yaml',
    `Apply the "Hub impact" items after ${hubVersion} in CHANGELOG.md`);
}
if (existsSync(join(hub, 'kosular')) || projects.some((p) => p.test_dir && existsSync(join(hub, p.test_dir, 'bilinen-hatalar.json')))) {
  finding('error', 'scaffold-bootstrap: version upgrade', 'Hub uses pre-0.27.0 file names (kosular/, bilinen-hatalar.json)', '.',
    'node <nobetci>/_shared/tools/migrate-hub.mjs <hub>');
}

// .env values (for comparison only; never printed)
function envValues(folder) {
  const p = join(folder, '.env');
  if (!existsSync(p)) return [];
  return read(p).split('\n')
    .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/))
    .filter(Boolean)
    .map(([, k, v]) => [k, v.trim().replace(/^["']|["']$/g, '')])
    .filter(([, v]) => v.length >= 6 && !/^https?:\/\/(localhost|127\.)/.test(v) && !/^(true|false|\d+)$/.test(v))
    // Secret: the name suggests a credential/connection or the value is an e-mail. Others (container name, channel
    // code) are environment-specific but not secret; they may equal the project name, so they are reported as info.
    .map(([k, v]) => [k, v, /PASS|PWD|SECRET|TOKEN|KEY|CREDENTIAL|AUTH|EMAIL|USER|LOGIN|DSN|DATABASE_URL|DB_URL|EXEC/i.test(k) || /@.+\./.test(v)]);
}

/** Does the value occur in the text as a separate token (not inside a longer word)? */
function containsValue(text, v) {
  const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${esc}($|[^\\p{L}\\p{N}_])`, 'u').test(text);
}

// ---------- per project ----------
for (const p of projects) {
  const td = p.test_dir ? join(hub, p.test_dir) : null;
  if (!td || !existsSync(td)) {
    finding('error', 'projects.yaml', `${p.name}: test_dir not found (${p.test_dir ?? 'undefined'})`, 'projects.yaml');
    continue;
  }
  const features = filesUnder(join(td, 'features'), ['.feature']);
  const steps = filesUnder(join(td, 'steps'), ['.ts', '.js']);
  const code = filesUnder(td, ['.ts', '.js', '.mjs']);

  // Is a code file imported by another file (outside comments) or named in a package.json script?
  const codeTexts = code.map((c) => [c, read(c)]);
  const pkg = existsSync(join(td, 'package.json')) ? read(join(td, 'package.json')) : '';
  // Mobile hub (_shared/mobile.md): type mobile in projects.yaml, or an Appium client in package.json.
  const mobile = p.type === 'mobile' || /"webdriverio"/.test(pkg);
  const isUsed = (c) => {
    const name = c.split(/[\\/]/).pop().replace(/\.[cm]?[tj]s$/, '');
    const re = new RegExp(`['"\`][^'"\`]*[\\\\/]${name}(\\.[cm]?[tj]s)?['"\`]`);
    return pkg.includes(`${name}.`) || codeTexts.some(([c2, t]) => c2 !== c &&
      t.split('\n').some((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && re.test(l)));
  };

  // KB domain ids
  let kbDomains = null;
  if (p.local_path && existsSync(join(p.local_path, 'knowledge', 'domains'))) {
    kbDomains = new Set(readdirSync(join(p.local_path, 'knowledge', 'domains')).filter((d) =>
      statSync(join(p.local_path, 'knowledge', 'domains', d)).isDirectory()));
  }

  // --- feature files: tags, quarantine, blocked, credentials
  const usedSteps = [];
  const bugTags = [];
  const envs = envValues(td);
  // Gherkin keywords: English + Turkish (`# language: tr`) — full list in gherkin-keys.mjs.
  const GH = GHERKIN;
  for (const f of features) {
    const lines = read(f).split('\n');
    let featureTags = [];
    let pending = [];
    let outlineSteps = [];
    let tableHeader = null;
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith('@')) {
        pending.push(...t.split(/\s+/).filter((x) => x.startsWith('@')));
        return;
      }
      if (GH.feature.test(t)) {
        featureTags = pending;
        pending = [];
        return;
      }
      if (GH.scenario.test(t)) {
        const tags = [...featureTags, ...pending];
        const place = `${rel(f)}:${i + 1}`;
        for (const required of ['@domain:', '@layer:', '@risk:']) {
          if (!tags.some((x) => x.startsWith(required))) {
            finding('error', 'test-standards §9', `Required tag missing: ${required}…`, place, "Add it to the scenario's tag line");
          }
        }
        if (mobile && !tags.some((x) => /^@platform:(android|ios)$/.test(x))) {
          finding('error', 'mobile.md §9', 'Required tag missing: @platform:android / @platform:ios', place, 'Add the platforms the scenario is valid on (usually on the Feature line)');
        }
        const dom = tags.find((x) => x.startsWith('@domain:'));
        if (dom && kbDomains && !kbDomains.has(dom.slice(8))) {
          finding('error', 'test-standards §9', `@domain value not in the knowledge base: ${dom.slice(8)} (KB: ${[...kbDomains].join(', ')})`, place,
            'Write the tag exactly as the KB domain id');
        }
        if (tags.includes('@blocked')) {
          finding('warning', 'test-board: blocked', '@blocked without a reason; the board shows "not specified"', place, 'Use @blocked:<reason>');
        }
        if (tags.includes('@quarantine')) quarantined.push({ f, line: i + 1, place });
        for (const b of tags.filter((x) => x.startsWith('@bug:'))) bugTags.push({ key: b.slice(5), place });
        pending = [];
        outlineSteps = [];
        tableHeader = null;
        return;
      }
      if (GH.step.test(t)) {
        const text = t.replace(GH.step, '');
        usedSteps.push({ text, place: `${rel(f)}:${i + 1}` });
        if (text.includes('<')) outlineSteps.push(text);
        return;
      }
      // Scenario Outline: expand <parameter> steps with every Examples row (the whole step may come from the table).
      if (GH.examples.test(t)) {
        tableHeader = null;
        return;
      }
      if (t.startsWith('|') && outlineSteps.length) {
        const cells = t.split('|').slice(1, -1).map((h) => h.trim());
        if (!tableHeader) {
          tableHeader = cells;
        } else {
          for (const step of outlineSteps) {
            usedSteps.push({
              text: step.replace(/<([^>]+)>/g, (m, name) => (tableHeader.includes(name) ? cells[tableHeader.indexOf(name)] : m)),
              place: `${rel(f)}:${i + 1}`,
            });
          }
        }
        return;
      }
      if (t && !t.startsWith('#')) pending = t.startsWith('@') ? pending : [];
    });
    // credentials (the value is never printed, only the variable name)
    const text = read(f);
    for (const [k, v, secret] of envs) {
      if (secret && containsValue(text, v)) {
        finding('error', 'test-standards §3 (credentials)', 'Secret .env values appear in a feature file', `${rel(f)} (${k})`,
          'Write a role/account key in the scenario and resolve the value from the environment in the step');
      }
    }
  }

  // --- known bugs register (test-standards §10.1): are @bug keys consistent with the register?
  const registerPath = join(td, 'known-bugs.json');
  if (existsSync(registerPath)) {
    let register = [];
    try { register = JSON.parse(read(registerPath)); } catch { finding('error', 'test-standards §10.1', 'known-bugs.json could not be read (invalid JSON)', rel(registerPath)); }
    const keys = new Set(register.map((r) => r.key));
    for (const b of bugTags.filter((x) => !keys.has(x.key))) {
      finding('warning', 'test-standards §10.1', `@bug:${b.key} is not in known-bugs.json`, b.place, 'Add the record; fine if it is an external tracker key');
    }
    for (const r of register) {
      if (r.scope === 'scenario' && !bugTags.some((b) => b.key === r.key)) {
        finding('info', 'test-standards §10.1', `${r.key} is scenario-scoped but no scenario has @bug:${r.key} (remove the record if the bug is fixed)`, rel(registerPath));
      }
      if (r.scope === 'suite') {
        try { new RegExp(r.symptom ?? ''); } catch { finding('error', 'test-standards §10.1', `${r.key}: symptom is not a valid regular expression`, rel(registerPath)); }
        if (!r.symptom) finding('warning', 'test-standards §10.1', `${r.key}: suite-scoped record has no symptom; failures cannot be matched`, rel(registerPath));
      }
    }
  }

  // --- schemas generated from OpenAPI (test-standards §4.8): present, and generated from the current spec?
  if (p.openapi) {
    const specPath = p.openapi.startsWith('hub:') ? join(hub, p.openapi.slice(4)) : join(p.local_path ?? '', p.openapi);
    const gen = join(td, 'lib', 'schemas', 'openapi.gen.ts');
    if (!existsSync(specPath)) {
      finding('error', 'test-standards §4.8', `openapi spec not found: ${p.openapi}`, 'projects.yaml', 'Fix the path (relative to local_path or with the hub: prefix)');
    } else if (!existsSync(gen)) {
      finding('warning', 'test-standards §4.8', 'openapi is set but lib/schemas/openapi.gen.ts is missing; are response schemas written by hand?', p.test_dir, 'npm run schemas');
    } else {
      // The generator writes the sha256 digest of the raw spec text into the header (same for JSON and YAML).
      const digest = createHash('sha256').update(read(specPath)).digest('hex').slice(0, 16);
      const inFile = read(gen).match(/sha256\): (\w+)/)?.[1];
      if (inFile !== digest) {
        finding('warning', 'test-standards §4.8', `openapi.gen.ts was generated from another version of the spec (file ${inFile ?? 'no digest'}, current ${digest})`, rel(gen),
          'npm run schemas; put the diff in the plan draft as a "schema change"');
      }
    }
    if (!/"schemas:check"/.test(pkg)) finding('info', 'scaffold-bootstrap: API skeleton', 'package.json has no schemas:check; CI does not catch drift', p.test_dir, 'Add the script and run it in CI before the tests');
  }

  // --- locator profile (test-standards §5.2): no styling classes, structural selectors justified and budgeted
  const profile = locatorProfile(codeTexts.filter(([c]) => /[\\/](lib|steps)[\\/]/.test(c)).map(([c, t]) => [rel(c), t]));
  if (profile.total) {
    for (const place of profile.style) {
      finding('warning', 'test-standards §5.2', 'Locator depends on a styling class', place, 'Use role/label/text or a meaningful attribute; otherwise @blocked:no-stable-locator');
    }
    const s = profile.counts.structural;
    const share = Math.round((s / profile.total) * 100);
    const summary = Object.entries(profile.counts).map(([k, v]) => `${k} ${v}`).join(', ');
    finding(share > STRUCTURAL_BUDGET ? 'warning' : 'info', 'test-standards §5.2', `Locator profile: ${summary} (structural ${share}%, budget ${STRUCTURAL_BUDGET}%)`, p.test_dir,
      share > STRUCTURAL_BUDGET ? 'Turn structural selectors into role/label/text; justify the rest with "// structural: <reason>"' : undefined);
    if (profile.unjustifiedStructural.length) {
      finding('info', 'test-standards §5.2', `Unjustified structural selector (${profile.unjustifiedStructural.length})`, profile.unjustifiedStructural.slice(0, 5).join(', '),
        'Write "// structural: <reason>" above or at the end of the line');
    }
  }

  // --- mobile locator profile (mobile.md §7): text locators budgeted like structural ones; unverified iOS ids counted
  if (mobile) {
    const screens = codeTexts.filter(([c]) => /[\\/]lib[\\/]screens[\\/]/.test(c) && !/base\.screen\.ts$/.test(c));
    const count = (re) => screens.reduce((n, [, t]) => n + (t.match(re) ?? []).length, 0);
    const byId = count(/\bbyTestId\(/g);
    const byLabel = count(/\bbyA11yLabel\(/g);
    const byText = count(/\bbyText\(/g);
    const total = byId + byLabel + byText;
    if (total) {
      const share = Math.round((byText / total) * 100);
      finding(share > STRUCTURAL_BUDGET ? 'warning' : 'info', 'mobile.md §7', `Mobile locator profile: test id ${byId}, accessibility label ${byLabel}, text ${byText} (text ${share}%, budget ${STRUCTURAL_BUDGET}%)`, p.test_dir,
        share > STRUCTURAL_BUDGET ? 'Ask the developers for testIDs on these elements' : undefined);
    }
    const unverified = count(/\/\/\s*ios:\s*unverified/g);
    if (unverified) finding('info', 'mobile.md §1', `iOS locators not yet run on a device: ${unverified}`, p.test_dir, 'Verify them on the first macOS run and remove the notes');
  }

  // --- step definitions: duplicates and unused
  const definitions = [];
  for (const s of steps) {
    const text = read(s);
    const re = /\b(Given|When|Then|Step)\(\s*(['"`])((?:\\.|(?!\2).)*)\2/g;
    let m;
    while ((m = re.exec(text))) {
      definitions.push({ pattern: m[3].replace(/\\(['"`\\])/g, '$1'), place: `${rel(s)}:${text.slice(0, m.index).split('\n').length}` });
    }
  }
  const seen = new Map();
  for (const d of definitions) {
    if (seen.has(d.pattern)) {
      finding('error', 'test-plan-approval D (duplicate step)', `The same step is defined twice: "${d.pattern}"`, `${d.place} and ${seen.get(d.pattern)}`,
        'Delete one; shared steps live in steps/common.steps.ts');
    } else seen.set(d.pattern, d.place);
  }
  const patternRe = (d) => new RegExp('^' + d
    .replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '{' || c === '}' ? c : '\\' + c))
    .replace(/\{string\}/g, '"[^"]*"')
    .replace(/\{int\}/g, '-?\\d+')
    .replace(/\{float\}/g, '-?\\d+(?:\\.\\d+)?')
    .replace(/\{word\}/g, '\\S+')
    .replace(/\{\}/g, '.*')
    .replace(/\\\(([^)]*)\\\)/g, '(?:$1)?') + '$');
  for (const d of definitions) {
    let re;
    try { re = patternRe(d.pattern); } catch { continue; }
    const uses = usedSteps.filter((a) => re.test(a.text.replace(/<[^>]+>/g, '"x"')) || re.test(a.text));
    if (!uses.length && !d.pattern.includes('<')) {
      finding('info', 'code maintenance', `Step not used by any scenario: "${d.pattern}"`, d.place, 'Delete it if it is really unneeded');
    }
  }

  // --- code: forbidden patterns, environment resets, secrets
  for (const c of code) {
    const text = read(c);
    const name = rel(c);
    const lineNo = (idx) => text.slice(0, idx).split('\n').length;
    const search = (re, severity, rule, message, suggestion) => {
      let m;
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
      while ((m = g.exec(text))) finding(severity, rule, message, `${name}:${lineNo(m.index)}`, suggestion);
    };
    search(/waitForTimeout\(|setTimeout\(\s*r\s*,/, 'error', 'test-standards §5.3 / §4.13', 'Fixed wait', 'Use expect(locator) or expect.poll');
    search(/\btest\.only\(|\.only\(/, 'error', 'test-standards §12', 'test.only committed', 'Remove it');
    search(/xpath=|\/\/\*\[|locator\(\s*['"]\/\/|\$\$?\(\s*['"`]\(?\/\//, 'error', 'test-standards §5.2 / mobile.md §7', 'XPath locator', 'Role/label/test-id or a stable CSS selector; on mobile byTestId / byA11yLabel');
    search(/\b(driver|browser|app|this\.d)\.pause\(/, 'error', 'mobile.md §8', 'Fixed wait (pause)', 'Use the waiting helpers (expectShown / expectHidden) or expect.poll');
    if (mobile) {
      search(/\.(instance|index)\(\d+\)|['"`](android\.widget\.|XCUIElementType)\w+['"`]/, 'error', 'mobile.md §7', 'Index or class-name locator', 'Use byTestId / byA11yLabel; ask the developers for a testID otherwise');
    }
    if (!/sweep\.ts$/.test(c)) { // the sweeper only deletes its own prefixed records; that is not a reset
      const used = /playwright\.config/.test(c) || isUsed(c);
      search(/npm run seed|db:seed|migrate:fresh|doctrine:fixtures:load|FLUSHALL|TRUNCATE\s+TABLE/i,
        used ? 'error' : 'info', 'test-standards §7 rule 8',
        used ? 'Command that resets the whole environment' : 'Environment reset command in a file nothing calls (dead code)',
        used ? 'Scenarios set up and delete their own data; the only exception is test_env_exclusive' : 'Remove the file or mark it so it is not wired back by mistake');
    }
    if (/playwright\.config/.test(c) && /globalSetup[^\n]*seed/i.test(text)) {
      finding('error', 'test-standards §7 rule 8', 'globalSetup seeds the environment', name, 'Take the seed out of globalSetup');
    }
    if (/steps[\\/]/.test(name)) {
      search(/(['"`])https?:\/\/[^'"`]+\1|(['"`])\/api\//, 'error', 'test-standards §4.13', 'URL inside a step', 'Routes live in the service/page object');
      search(/\bpage\.goto\(/, 'warning', 'test-standards §5.4', 'page.goto inside a step', 'Use a page object method');
      search(/\bnew [A-Z]\w*(Service|Client)\(/, 'error', 'test-standards §4.6', 'Service instantiated inside a step', 'Take it as a fixture parameter');
    }
    for (const [k, v, secret] of envs) {
      if (!containsValue(text, v)) continue;
      if (secret) finding('error', 'test-standards §4.11', 'Secret .env values appear in code', `${name} (${k})`, 'Read the value through env.ts');
      else finding('info', 'test-standards §4.11', 'Environment-specific .env value hard-coded', `${name} (${k})`, 'Define it as a default that env can override (§7.2 rule 4)');
    }
  }

  // --- scaffold parts
  const has = (p_) => existsSync(join(td, p_));
  const cfg = has('playwright.config.ts') ? read(join(td, 'playwright.config.ts')) : '';
  const eslint = has('eslint.config.mjs') ? read(join(td, 'eslint.config.mjs')) : '';
  if (!has('lib/support/preflight.ts')) finding('warning', 'test-standards §7.2', 'No environment preflight', p.test_dir, 'templates/preflight.ui.ts');
  if (!has('lib/support/sweep.ts')) finding('warning', 'test-standards §7 rule 9', 'No leftover-data sweeper', p.test_dir, 'templates/sweep.ts');
  if (!eslint) finding('warning', 'test-standards §12', 'No ESLint configuration', p.test_dir, 'templates/eslint.config.mjs');
  else if (!/steps\/\*\*\/\*\.ts/.test(eslint) || !/no-restricted-syntax/.test(eslint)) {
    finding('warning', 'test-standards §12', 'No ESLint step-layer rules (old template)', `${p.test_dir}/eslint.config.mjs`, 'Update from templates/eslint.config.mjs');
  }
  // §14 accessibility: with a11y on there must be scenarios; exceptions need a selector and a reason
  if (p.a11y && !features.some((f) => /@a11y/.test(read(f)))) {
    finding('warning', 'test-standards §14', 'a11y is on but there is no @a11y scenario', `${p.test_dir}/features`, 'Add an @a11y scenario per screen');
  }
  // §15: a ratio tolerance in visual tests misses small shifts; §15/§16 scenarios stay out of the default run
  for (const [c] of codeTexts.filter(([, t]) => /maxDiffPixelRatio:/.test(t))) {
    finding('warning', 'test-standards §15', 'Ratio tolerance in a visual comparison (maxDiffPixelRatio)', rel(c), 'Use the strict default or a justified maxDiffPixels');
  }
  if (cfg && features.some((f) => /@(visual|performance)/.test(read(f))) && !/@visual|@performance/.test(cfg)) {
    finding('warning', 'test-standards §15–16', '@visual/@performance scenarios are not separated from the default run', `${p.test_dir}/playwright.config.ts`, 'Separate project + grepInvert');
  }
  const a11yExc = join(td, 'a11y-exceptions.json');
  if (existsSync(a11yExc)) {
    let exc = {};
    try { exc = JSON.parse(read(a11yExc)); } catch { finding('error', 'test-standards §14', 'a11y-exceptions.json could not be read', `${p.test_dir}/a11y-exceptions.json`, 'Fix the JSON'); }
    for (const [rule, v] of Object.entries(exc)) {
      if (!v?.selector || !v?.reason || !v?.approved_by) {
        finding('error', 'test-standards §14', `a11y exception incomplete (selector/reason/approved_by): ${rule}`, `${p.test_dir}/a11y-exceptions.json`, 'An exception that turns a rule off entirely is not accepted');
      }
    }
    if (Object.keys(exc).length) finding('info', 'test-standards §14', `a11y exceptions: ${Object.keys(exc).length}`, `${p.test_dir}/a11y-exceptions.json`, 'Review periodically');
  }
  if (cfg && !/BRANCH_ONLY_TICKETS/.test(cfg) && features.some((f) => /@ticket:/.test(read(f)))) {
    finding('info', 'scaffold-bootstrap: unmerged branches', 'No BRANCH_ONLY_TICKETS pattern', `${p.test_dir}/playwright.config.ts`,
      'Scenarios of unmerged branches can turn red in main runs');
  }
  // Justification: a comment on the `workers: 1` line or in the 8 lines above it (start of the project block)
  const cfgLines = cfg.split('\n');
  const unjustifiedWorkers = cfgLines.some((l, i) => /workers:\s*1\b/.test(l) &&
    !cfgLines.slice(Math.max(0, i - 8), i + 1).some((x) => /\/\/|\/\*|\*\s/.test(x)));
  if (cfg && unjustifiedWorkers) {
    finding('warning', 'test-standards §7 rule 8', 'workers: 1 without a reason', `${p.test_dir}/playwright.config.ts`, 'Write the reason as a comment');
  }
  const gi = existsSync(join(td, '.gitignore')) ? read(join(td, '.gitignore')) : (existsSync(join(hub, '.gitignore')) ? read(join(hub, '.gitignore')) : '');
  for (const g of ['.env', '.auth', 'reports', 'test-results', 'playwright-report', '.features-gen']) {
    if (!gi.split('\n').some((l) => l.trim().replace(/\/$/, '') === g || l.trim() === g + '*' || l.trim() === `${g}/`)) {
      finding(g === '.env' || g === '.auth' ? 'error' : 'warning', 'scaffold-bootstrap: CI/CD', `${g} is not in .gitignore`, p.test_dir, 'Add it');
    }
  }
}

// ---------- CI definition (hub level) ----------
{
  const wfRoot = join(hub, '.github', 'workflows');
  // GitLab: .gitlab-ci.yml and the files it includes with `local:` (the orchestrator job lives in .gitlab/nobetci.yml).
  const gitlabRoot = existsSync(join(hub, '.gitlab-ci.yml')) ? ['.gitlab-ci.yml'] : [];
  const gitlabIncludes = gitlabRoot.length
    ? [...read(join(hub, '.gitlab-ci.yml')).matchAll(/local:\s*['"]?\/?([^'"\s},\]]+)/g)].map((m) => m[1]).filter((f) => existsSync(join(hub, f)))
    : [];
  const ciFiles = [
    ...gitlabRoot,
    ...gitlabIncludes,
    ...(existsSync(wfRoot) ? readdirSync(wfRoot).filter((d) => /\.ya?ml$/.test(d)).map((d) => `.github/workflows/${d}`) : []),
  ];
  if (!ciFiles.length) {
    finding('info', 'scaffold-bootstrap: CI/CD', 'No CI definition (runs locally only)', '.', 'templates/gitlab-ci.yml or templates/github-actions.yml');
  } else {
    const ci = ciFiles.map((d) => read(join(hub, d))).join('\n');
    if (!/npm run (-s )?doctor\b/.test(ci)) finding('warning', 'test-standards §7.2', 'CI does not run the preflight (doctor) before the tests', ciFiles.join(', '), 'Add the doctor job from the template');
    if (!/npm run (-s )?sweep\b/.test(ci)) finding('warning', 'test-standards §7 rule 9', 'CI does not run the sweep (dry) after the tests', ciFiles.join(', '), 'Add the sweep job from the template');
  }
}

// ---------- quarantine age (when the hub is a git repo) ----------
for (const q of quarantined) {
  let days = null;
  try {
    const out = execFileSync('git', ['-C', hub, 'blame', '-L', `${Math.max(1, q.line - 3)},${q.line}`, '--porcelain', '--', relative(hub, q.f)],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const times = [...out.matchAll(/^author-time (\d+)/gm)].map((m) => Number(m[1]));
    if (times.length) days = Math.floor((Date.now() / 1000 - Math.min(...times)) / 86400);
  } catch { /* not a git repo */ }
  if (days === null) finding('info', 'test-standards §11', 'Scenario in quarantine (age unknown: the hub is not a git repo)', q.place, 'Check the reason note and the owner');
  else if (days > QUARANTINE_DAYS) finding('warning', 'test-standards §11', `In quarantine for ${days} days`, q.place, 'Fix the root cause or decide whether the scenario is still needed');
  else finding('info', 'test-standards §11', `In quarantine (${days} days)`, q.place, '');
}

// ---------- report ----------
// Findings with the same (severity, rule, message) form one line: one line per scenario is noise.
const order = { error: 0, warning: 1, info: 2 };
const groups = new Map();
for (const f of findings) {
  const k = `${f.severity}|${f.rule}|${f.message}`;
  if (!groups.has(k)) groups.set(k, { ...f, places: [] });
  if (f.place) groups.get(k).places.push(f.place);
}
const summary = [...groups.values()].sort((a, b) =>
  order[a.severity] - order[b.severity] || b.places.length - a.places.length || a.rule.localeCompare(b.rule));
const counts = { error: 0, warning: 0, info: 0 };
summary.forEach((f) => { counts[f.severity] += 1; });
const mark = { error: '✗', warning: '!', info: 'i' };
console.log(`Hub check: ${hub}`);
console.log(`Projects: ${projects.map((p) => p.name).join(', ')} · hub version: ${hubVersion ?? 'unknown'} · skills version: ${skillsVersion ?? '?'}`);
console.log(`Result: ${counts.error} errors, ${counts.warning} warnings, ${counts.info} info (distinct findings; ${findings.length} places in total)\n`);
for (const f of summary) {
  const place = f.places.length > 3 ? `${f.places.slice(0, 3).join(', ')} … (+${f.places.length - 3} places)` : f.places.join(', ');
  console.log(`${mark[f.severity]} [${f.rule}] ${f.message}${f.places.length > 1 ? ` — in ${f.places.length} places` : ''}` +
    `${place ? `\n    ${place}` : ''}${f.suggestion ? `\n    → ${f.suggestion}` : ''}`);
}
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ hub, hubVersion, skillsVersion, counts, findings: summary }, null, 2));
process.exit(counts.error ? 1 : 0);
