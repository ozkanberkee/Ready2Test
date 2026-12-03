#!/usr/bin/env node
/**
 * OpenAPI 3.0 / 3.1 → zod schemas (test-standards §4.8). No dependencies; a YAML spec needs the `yaml` package in the
 * hub (resolved from the hub's node_modules).
 *
 *   node openapi-zod.mjs <spec.json|yaml> --out <hub>/<test_dir>/lib/schemas/openapi.gen.ts [--strict] [--check]
 *
 * The generated file has:
 *   - for every schema in `components.schemas`: `export const <Name>Schema` and `export type <Name> = z.infer<…>`;
 *   - `responseSchemas`: "METHOD /path" → status code → JSON response schema (BaseClient validates responses with it);
 *   - the spec digest (sha256) in the header. The file is never edited by hand; it is regenerated when the spec changes.
 *
 * --strict  reject undocumented fields (.strict()). Default: allow extra fields like OpenAPI's own default
 *           (.passthrough()); objects with `additionalProperties: false` are always strict.
 * --check   do not write; exit 1 if the existing file differs from what the spec would generate (drift check in CI).
 *
 * `--siki` and `--kontrol` (before 0.27.0) are accepted as aliases. The generated code works with zod 3 and zod 4.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

/** Turns a schema name into a valid TS identifier: "order-item" → "OrderItem". */
export function identifier(name) {
  const t = name.replace(/[^A-Za-z0-9_$]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[a-z]/, (c) => c.toUpperCase());
  return /^[0-9]/.test(t) ? `_${t}` : t || '_';
}

const literal = (s) => JSON.stringify(s);
const key = (k) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : literal(k));

/** "#/components/schemas/X" → X; any other $ref cannot be resolved. */
function refName(ref) {
  const m = ref.match(/^#\/components\/schemas\/(.+)$/);
  if (!m) throw new Error(`unsupported $ref: ${ref} (only #/components/schemas/…)`);
  return decodeURIComponent(m[1].replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Component names a schema refers to, directly or indirectly. */
function references(schema, set = new Set()) {
  if (!schema || typeof schema !== 'object') return set;
  if (Array.isArray(schema)) { for (const s of schema) references(s, set); return set; }
  if (typeof schema.$ref === 'string') { set.add(refName(schema.$ref)); return set; }
  for (const v of Object.values(schema)) references(v, set);
  return set;
}

/** Orders components by dependency; names that take part in a cycle are returned in `cyclic`. */
export function sortComponents(components) {
  const order = [];
  const state = new Map(); // 1: visiting, 2: done
  const cyclic = new Set();
  const visit = (name, path) => {
    if (state.get(name) === 2) return;
    if (state.get(name) === 1) { for (const a of path.slice(path.indexOf(name))) cyclic.add(a); return; }
    state.set(name, 1);
    for (const r of references(components[name])) if (r in components) visit(r, [...path, name]);
    state.set(name, 2);
    order.push(name);
  };
  for (const name of Object.keys(components).sort()) visit(name, [name]);
  return { order, cyclic };
}

/** Turns one OpenAPI schema into a zod expression. `ctx.lazy`: cyclic names are referred to with z.lazy. */
export function zodExpression(s, ctx) {
  if (s === true || s === undefined || (s && typeof s === 'object' && !Array.isArray(s) && Object.keys(s).length === 0)) return 'z.unknown()';
  if (s === false) return 'z.never()';
  if (s.$ref) {
    const name = identifier(refName(s.$ref)) + 'Schema';
    const expr = ctx.lazy.has(refName(s.$ref)) ? `z.lazy(() => ${name})` : name;
    // OpenAPI 3.1 allows nullable/description next to $ref; 3.0 ignores them.
    return s.nullable ? `${expr}.nullable()` : expr;
  }
  let expr = core(s, ctx);
  const types = Array.isArray(s.type) ? s.type : [s.type];
  if (s.nullable === true && !types.includes('null')) expr += '.nullable()';
  return expr;
}

function core(s, ctx) {
  if (s.allOf) {
    const parts = s.allOf.map((p) => zodExpression(p, ctx));
    const local = { ...s }; delete local.allOf;
    if (Object.keys(local).some((k) => ['properties', 'required', 'type', 'additionalProperties'].includes(k))) parts.push(core(local, ctx));
    return parts.length === 1 ? parts[0] : parts.slice(1).reduce((a, b) => `${a}.and(${b})`, parts[0]);
  }
  for (const k of ['oneOf', 'anyOf']) {
    if (s[k]) {
      const options = s[k].map((p) => zodExpression(p, ctx));
      return options.length === 1 ? options[0] : `z.union([${options.join(', ')}])`;
    }
  }
  if ('const' in s) return s.const === null ? 'z.null()' : `z.literal(${literal(s.const)})`;
  if (Array.isArray(s.enum)) {
    const values = s.enum.filter((d) => d !== null);
    const nullable = s.enum.includes(null) && !(s.nullable === true);
    let e;
    if (values.length && values.every((d) => typeof d === 'string')) e = `z.enum([${values.map(literal).join(', ')}])`;
    else {
      const lit = values.map((d) => `z.literal(${literal(d)})`);
      e = lit.length === 1 ? lit[0] : lit.length ? `z.union([${lit.join(', ')}])` : 'z.null()';
    }
    return nullable && values.length ? `${e}.nullable()` : e;
  }
  const types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  if (types.length > 1) {
    const options = types.map((t) => (t === 'null' ? 'z.null()' : core({ ...s, type: t }, ctx)));
    return `z.union([${options.join(', ')}])`;
  }
  const type = types[0] ?? (s.properties || s.additionalProperties !== undefined ? 'object' : s.items ? 'array' : null);
  switch (type) {
    case 'string': return stringSchema(s);
    case 'integer': return numberSchema(s, 'z.number().int()');
    case 'number': return numberSchema(s, 'z.number()');
    case 'boolean': return 'z.boolean()';
    case 'null': return 'z.null()';
    case 'array': {
      let a = `z.array(${zodExpression(s.items ?? {}, ctx)})`;
      if (s.minItems !== undefined) a += `.min(${s.minItems})`;
      if (s.maxItems !== undefined) a += `.max(${s.maxItems})`;
      return a;
    }
    case 'object': return objectSchema(s, ctx);
    default: return 'z.unknown()';
  }
}

function stringSchema(s) {
  // Only reliable formats are validated; the others (e.g. "password", "byte") are plain strings.
  let e = 'z.string()';
  if (s.format === 'date-time') e += '.datetime({ offset: true })';
  else if (s.format === 'date') e += '.date()';
  else if (s.format === 'email') e += '.email()';
  else if (s.format === 'uuid') e += '.uuid()';
  else if (s.format === 'uri' || s.format === 'url') e += '.url()';
  if (s.minLength !== undefined) e += `.min(${s.minLength})`;
  if (s.maxLength !== undefined) e += `.max(${s.maxLength})`;
  if (s.pattern) e += `.regex(new RegExp(${literal(s.pattern)}))`;
  return e;
}

function numberSchema(s, e) {
  // 3.0: exclusiveMinimum is a boolean; 3.1: a number.
  if (typeof s.exclusiveMinimum === 'number') e += `.gt(${s.exclusiveMinimum})`;
  else if (s.minimum !== undefined) e += s.exclusiveMinimum === true ? `.gt(${s.minimum})` : `.min(${s.minimum})`;
  if (typeof s.exclusiveMaximum === 'number') e += `.lt(${s.exclusiveMaximum})`;
  else if (s.maximum !== undefined) e += s.exclusiveMaximum === true ? `.lt(${s.maximum})` : `.max(${s.maximum})`;
  if (s.multipleOf !== undefined) e += `.multipleOf(${s.multipleOf})`;
  return e;
}

function objectSchema(s, ctx) {
  const required = new Set(s.required ?? []);
  const fields = Object.entries(s.properties ?? {}).map(([k, v]) => {
    let e = zodExpression(v, ctx);
    // Response validation: writeOnly fields (e.g. a password) never come back in a response, so they are not required.
    if (!required.has(k) || (v && v.writeOnly)) e += '.optional()';
    return `${key(k)}: ${e}`;
  });
  const e = fields.length ? `z.object({ ${fields.join(', ')} })` : 'z.object({})';
  const extra = s.additionalProperties;
  if (extra === false) return `${e}.strict()`;
  if (extra && typeof extra === 'object' && Object.keys(extra).length) {
    const value = zodExpression(extra, ctx);
    return fields.length ? `${e}.catchall(${value})` : `z.record(z.string(), ${value})`;
  }
  return ctx.strict && extra === undefined ? `${e}.strict()` : `${e}.passthrough()`;
}

/** Resolves a $ref into components.responses. */
function resolveResponse(spec, r) {
  const m = r?.$ref?.match(/^#\/components\/responses\/(.+)$/);
  return m ? spec.components?.responses?.[m[1]] : r;
}

/** Schema of the JSON content type ("application/json", "application/problem+json" …). */
function jsonSchema(response) {
  const content = response?.content ?? {};
  const type = Object.keys(content).find((t) => /^application\/([\w.-]+\+)?json\b/.test(t));
  return type ? content[type].schema ?? null : null;
}

/** Spec object → TypeScript source. */
export function generate(spec, { strict = false, source = 'openapi', digest = '' } = {}) {
  const version = String(spec.openapi ?? spec.swagger ?? '');
  if (!/^3\./.test(version)) throw new Error(`only OpenAPI 3.x is supported (found: ${version || 'none'}); convert Swagger 2.0 first`);
  const components = spec.components?.schemas ?? {};
  const { order, cyclic } = sortComponents(components);
  const ctx = { lazy: cyclic, strict };
  const lines = [
    '// GENERATED — do not edit by hand. Nöbetçi _shared/tools/openapi-zod.mjs',
    `// Source: ${source} · OpenAPI ${version} · ${spec.info?.title ?? ''} ${spec.info?.version ?? ''}`.trimEnd(),
    `// Spec digest (sha256): ${digest}`,
    `// Mode: ${strict ? 'strict (undocumented fields are rejected)' : 'lenient (undocumented fields are allowed)'}`,
    "import { z } from 'zod';",
    '',
  ];
  for (const name of order) {
    const t = identifier(name);
    const expr = zodExpression(components[name], { ...ctx, lazy: cyclic });
    lines.push(cyclic.has(name) ? `export const ${t}Schema: z.ZodTypeAny = ${expr};` : `export const ${t}Schema = ${expr};`);
    lines.push(`export type ${t} = z.infer<typeof ${t}Schema>;`);
  }
  lines.push('', '/** "METHOD /path" → HTTP status code ("200", "4XX", "default") → JSON response schema. */');
  lines.push('export const responseSchemas: Record<string, Record<string, z.ZodTypeAny>> = {');
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const m of METHODS) {
      const op = item?.[m];
      if (!op) continue;
      const codes = Object.entries(op.responses ?? {})
        .map(([code, response]) => [code, jsonSchema(resolveResponse(spec, response))])
        .filter(([, schema]) => schema);
      if (!codes.length) continue;
      lines.push(`  ${literal(`${m.toUpperCase()} ${path}`)}: {`);
      for (const [code, schema] of codes) lines.push(`    ${literal(code)}: ${zodExpression(schema, ctx)},`);
      lines.push('  },');
    }
  }
  lines.push('};', '');
  lines.push('/** Finds the schema for a response status: the exact code, then a range like "2XX", then "default". */');
  lines.push('export function responseSchema(operation: string, status: number): z.ZodTypeAny | undefined {');
  lines.push('  const codes = responseSchemas[operation];');
  lines.push('  if (!codes) return undefined;');
  lines.push('  return codes[String(status)] ?? codes[`${String(status)[0]}XX`] ?? codes.default;');
  lines.push('}', '');
  return lines.join('\n');
}

async function readSpec(path) {
  const raw = readFileSync(path, 'utf8');
  if (/\.json$/i.test(path) || /^\s*\{/.test(raw)) return { raw, spec: JSON.parse(raw) };
  // YAML: the `yaml` package from the hub's (cwd) dependencies.
  const req = createRequire(resolve(process.cwd(), 'package.json'));
  let yaml;
  try { yaml = await import(pathToFileURL(req.resolve('yaml')).href); } catch {
    throw new Error('a YAML spec needs the `yaml` package in the hub (npm i -D yaml), or convert the spec to JSON');
  }
  return { raw, spec: (yaml.default ?? yaml).parse(raw) };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
  const input = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
  const output = opt('--out');
  if (!input || !output) {
    console.error('Usage: node openapi-zod.mjs <spec.json|yaml> --out <file.ts> [--strict] [--check]');
    process.exit(2);
  }
  const strict = args.includes('--strict') || args.includes('--siki');
  const check = args.includes('--check') || args.includes('--kontrol');
  const { raw, spec } = await readSpec(input);
  const digest = createHash('sha256').update(raw).digest('hex').slice(0, 16);
  const code = generate(spec, { strict, source: input.replace(/\\/g, '/').split('/').slice(-2).join('/'), digest });
  const schemaCount = Object.keys(spec.components?.schemas ?? {}).length;
  const opCount = (code.match(/^ {2}"[A-Z]+ /gm) ?? []).length;
  if (check) {
    const existing = existsSync(output) ? readFileSync(output, 'utf8').replace(/\r\n/g, '\n') : null;
    if (existing === code) { console.log(`up to date: ${output} (${schemaCount} schemas, ${opCount} operations)`); return; }
    const old = existing?.match(/sha256\): (\w+)/)?.[1] ?? 'none';
    const reason = !existing ? 'file missing'
      : old === digest ? 'same spec; the generation option (--strict) or the tool version differs, or the file was edited by hand'
        : `the spec changed (digest in file ${old}, current ${digest})`;
    console.error(`DRIFT: ${output} — ${reason}. Regenerate and review the diff; changed schemas may affect scenarios.`);
    process.exit(1);
  }
  writeFileSync(output, code);
  console.log(`${output} ← ${schemaCount} schemas, ${opCount} operations (digest ${digest})`);
}

function runDirectly() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])); } catch { return false; }
}

if (runDirectly()) main().catch((e) => { console.error(`ERROR: ${e.message}`); process.exit(2); });
