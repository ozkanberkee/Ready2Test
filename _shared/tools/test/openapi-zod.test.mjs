// node --test _shared/tools/test/openapi-zod.test.mjs — checks the generated source as text (no zod needed).
// That the generated schemas really validate with zod 3 and 4 was tried separately (CHANGELOG 0.17.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, zodExpression, sortComponents, identifier } from '../openapi-zod.mjs';

const spec = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'openapi-sample.json'), 'utf8'));
const code = generate(spec, { source: 'sample', digest: 'x' });
const ctx = { lazy: new Set(), strict: false };

test('identifier: dashes and spaces become capitals, a leading digit is kept', () => {
  assert.equal(identifier('order-summary'), 'OrderSummary');
  assert.equal(identifier('2fa token'), '_2faToken');
});

test('dependency order and cycles: Order after Money and Audit; Category is cyclic', () => {
  const { order, cyclic } = sortComponents(spec.components.schemas);
  assert.ok(order.indexOf('Money') < order.indexOf('Order'));
  assert.ok(order.indexOf('Audit') < order.indexOf('Order'));
  assert.deepEqual([...cyclic], ['Category']);
  assert.match(code, /export const CategorySchema: z\.ZodTypeAny = .*z\.lazy\(\(\) => CategorySchema\)/);
});

test('3.0 and 3.1 null forms', () => {
  assert.equal(zodExpression({ type: 'string', nullable: true }, ctx), 'z.string().nullable()');
  assert.equal(zodExpression({ type: ['string', 'null'] }, ctx), 'z.union([z.string(), z.null()])');
  assert.equal(zodExpression({ enum: ['A', null] }, ctx), 'z.enum(["A"]).nullable()');
});

test('number bounds: 3.0 boolean and 3.1 numeric exclusiveMinimum', () => {
  assert.equal(zodExpression({ type: 'integer', minimum: 1, exclusiveMinimum: true }, ctx), 'z.number().int().gt(1)');
  assert.equal(zodExpression({ type: 'number', exclusiveMinimum: 0, maximum: 5 }, ctx), 'z.number().gt(0).max(5)');
});

test('object: non-required and writeOnly fields are optional; additionalProperties false is strict; --strict changes the default', () => {
  assert.match(code, /secret: z\.string\(\)\.optional\(\)/);
  assert.match(code, /ProblemSchema = z\.object\(.*\)\.strict\(\)/);
  assert.match(code, /LineSchema = z\.object\(.*\)\.passthrough\(\)/);
  assert.match(generate(spec, { strict: true }), /LineSchema = z\.object\(.*\)\.strict\(\)/);
});

test('allOf intersection, oneOf union, const, formats', () => {
  assert.match(code, /OrderSchema = AuditSchema\.and\(z\.object\(/);
  assert.match(code, /payment: z\.union\(\[CardSchema, CashSchema\]\)\.optional\(\)/);
  assert.match(code, /kind: z\.literal\("card"\)/);
  assert.match(code, /id: z\.string\(\)\.uuid\(\)/);
  assert.match(code, /createdAt: z\.string\(\)\.datetime\(\{ offset: true \}\)/);
  assert.match(code, /meta: z\.record\(z\.string\(\), z\.number\(\)\.int\(\)\)\.optional\(\)/);
});

test('response map: components.responses $ref is resolved, problem+json is recognised, bodiless responses are skipped', () => {
  assert.match(code, /"GET \/orders\/\{id\}": \{\n {4}"200": OrderSchema,\n {4}"404": ProblemSchema,\n {4}"default": ProblemSchema,/);
  assert.doesNotMatch(code, /cancel/);
  assert.match(code, /export function responseSchema\(operation: string, status: number\)/);
});

test('Swagger 2.0 and an unsupported $ref give a clear error', () => {
  assert.throws(() => generate({ swagger: '2.0' }), /only OpenAPI 3\.x/);
  assert.throws(() => zodExpression({ $ref: 'other.json#/X' }, ctx), /unsupported \$ref/);
});
