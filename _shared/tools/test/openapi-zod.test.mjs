// node --test _shared/tools/test/openapi-zod.test.mjs — üretilen kaynağı metin olarak denetler (zod gerektirmez).
// Üretilen şemaların zod 3 ve 4 ile gerçekten doğruladığı ayrıca denenmiştir (CHANGELOG 0.17.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uret, zodIfadesi, sirala, tanimlayici } from '../openapi-zod.mjs';

const spec = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'openapi-ornek.json'), 'utf8'));
const kod = uret(spec, { kaynak: 'ornek', ozet: 'x' });
const bag = { lazy: new Set(), siki: false };

test('tanımlayıcı: tire ve boşluk büyük harfe, rakamla başlayan ad korunur', () => {
  assert.equal(tanimlayici('order-summary'), 'OrderSummary');
  assert.equal(tanimlayici('2fa token'), '_2faToken');
});

test('bağımlılık sırası ve döngü: Order, Money ve Audit\'ten sonra; Category döngüsel', () => {
  const { sira, dongusel } = sirala(spec.components.schemas);
  assert.ok(sira.indexOf('Money') < sira.indexOf('Order'));
  assert.ok(sira.indexOf('Audit') < sira.indexOf('Order'));
  assert.deepEqual([...dongusel], ['Category']);
  assert.match(kod, /export const CategorySchema: z\.ZodTypeAny = .*z\.lazy\(\(\) => CategorySchema\)/);
});

test('3.0 ve 3.1 null biçimleri', () => {
  assert.equal(zodIfadesi({ type: 'string', nullable: true }, bag), 'z.string().nullable()');
  assert.equal(zodIfadesi({ type: ['string', 'null'] }, bag), 'z.union([z.string(), z.null()])');
  assert.equal(zodIfadesi({ enum: ['A', null] }, bag), 'z.enum(["A"]).nullable()');
});

test('sayı sınırları: 3.0 boolean ve 3.1 sayısal exclusiveMinimum', () => {
  assert.equal(zodIfadesi({ type: 'integer', minimum: 1, exclusiveMinimum: true }, bag), 'z.number().int().gt(1)');
  assert.equal(zodIfadesi({ type: 'number', exclusiveMinimum: 0, maximum: 5 }, bag), 'z.number().gt(0).max(5)');
});

test('nesne: zorunlu olmayan ve writeOnly alan isteğe bağlı; additionalProperties false sıkı; --siki varsayılanı değiştirir', () => {
  assert.match(kod, /secret: z\.string\(\)\.optional\(\)/);
  assert.match(kod, /ProblemSchema = z\.object\(.*\)\.strict\(\)/);
  assert.match(kod, /LineSchema = z\.object\(.*\)\.passthrough\(\)/);
  assert.match(uret(spec, { siki: true }), /LineSchema = z\.object\(.*\)\.strict\(\)/);
});

test('allOf birleşimi, oneOf birliği, const, biçimler', () => {
  assert.match(kod, /OrderSchema = AuditSchema\.and\(z\.object\(/);
  assert.match(kod, /payment: z\.union\(\[CardSchema, CashSchema\]\)\.optional\(\)/);
  assert.match(kod, /kind: z\.literal\("card"\)/);
  assert.match(kod, /id: z\.string\(\)\.uuid\(\)/);
  assert.match(kod, /createdAt: z\.string\(\)\.datetime\(\{ offset: true \}\)/);
  assert.match(kod, /meta: z\.record\(z\.string\(\), z\.number\(\)\.int\(\)\)\.optional\(\)/);
});

test('yanıt haritası: components.responses $ref çözülür, problem+json tanınır, gövdesiz yanıt atlanır', () => {
  assert.match(kod, /"GET \/orders\/\{id\}": \{\n {4}"200": OrderSchema,\n {4}"404": ProblemSchema,\n {4}"default": ProblemSchema,/);
  assert.doesNotMatch(kod, /cancel/);
});

test('Swagger 2.0 ve desteklenmeyen $ref açık hata verir', () => {
  assert.throws(() => uret({ swagger: '2.0' }), /yalnızca OpenAPI 3\.x/);
  assert.throws(() => zodIfadesi({ $ref: 'dis.json#/X' }, bag), /desteklenmeyen \$ref/);
});
