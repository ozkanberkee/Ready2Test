// Generated from: features/sample.feature
// Test verisi: elle yazıldı, playwright-bdd 8.x/9.x çıktısının biçimini taklit eder (Linux yol ayıracı).
import { test } from "../../lib/fixtures.ts";

test.describe('Örnek akış', () => {

  test('Geçen senaryo', { tag: ['@domain:orders', '@layer:api', '@risk:low', '@ticket:QA-1', '@kb:orders/rules/r4-stok-negatif-olamaz'] }, async ({ Given, When, Then }) => {
    await Given('bir sipariş var', null, {});
    await When('sipariş onaylanır', null, {});
    await Then('durum "Onaylı" olur', null, {});
  });

  test('Kırılan senaryo', { tag: ['@domain:orders', '@layer:api', '@risk:high', '@ticket:QA-1', '@kb:orders/states/yasak:shipped->cancelled', '@kb:orders/rules/eski-kural'] }, async ({ Given, When, Then }) => {
    await Given('bir sipariş var', null, {});
    await When('sipariş iptal edilir', null, {});
    await Then('stok iade edilir', null, {});
  });

  test('Adımsız kırılan senaryo', { tag: ['@domain:orders', '@layer:ui', '@risk:low'] }, async ({ Given, Then }) => {
    await Given('sayfa açılır', null, {});
    await Then('tablo görünür', null, {});
  });

  test('Atlanan senaryo', { tag: ['@domain:orders', '@layer:ui', '@risk:low'] }, async ({ Given }) => {
    await Given('veri yok', null, {});
  });

  test('Manuel senaryo', { tag: ['@domain:orders', '@layer:ui', '@risk:low', '@manual'] }, async ({ Given, Then }) => {
    await Given('operatör ekranı açar', null, {});
    await Then('fiş yazdırılır', null, {});
  });

  test.describe('Tutar sınırları', () => {

    test('Example #1', { tag: ['@domain:orders', '@layer:api', '@risk:medium', '@ticket:QA-2'] }, async ({ When, Then }) => {
      await When('tutar "0" girilir', null, {});
      await Then('istek reddedilir', null, {});
    });

    test('Example #2', { tag: ['@domain:orders', '@layer:api', '@risk:medium', '@ticket:QA-2'] }, async ({ When, Then }) => {
      await When('tutar "10.001" girilir', null, {});
      await Then('istek reddedilir', null, {});
    });

  });

});

// == technical section ==

test.use({
  $test: [({}, use) => use(test), { scope: 'test', box: true }],
  $uri: [({}, use) => use('features/sample.feature'), { scope: 'test', box: true }],
  $bddFileData: [({}, use) => use(bddFileData), { scope: "test", box: true }],
});

const bddFileData = [ // bdd-data-start
  {"pwTestLine":7,"pickleLine":4,"tags":["@domain:orders","@layer:api","@risk:low","@ticket:QA-1","@kb:orders/rules/r4-stok-negatif-olamaz"],"steps":[{"pwStepLine":8,"gherkinStepLine":5,"keywordType":"Context","textWithKeyword":"Given bir sipariş var","stepMatchArguments":[]},{"pwStepLine":9,"gherkinStepLine":6,"keywordType":"Action","textWithKeyword":"When sipariş onaylanır","stepMatchArguments":[]},{"pwStepLine":10,"gherkinStepLine":7,"keywordType":"Outcome","textWithKeyword":"Then durum \"Onaylı\" olur","stepMatchArguments":[]}]},
  {"pwTestLine":13,"pickleLine":10,"tags":["@domain:orders","@layer:api","@risk:high","@ticket:QA-1","@kb:orders/states/yasak:shipped->cancelled","@kb:orders/rules/eski-kural"],"steps":[{"pwStepLine":14,"gherkinStepLine":11,"keywordType":"Context","textWithKeyword":"Given bir sipariş var","stepMatchArguments":[]},{"pwStepLine":15,"gherkinStepLine":12,"keywordType":"Action","textWithKeyword":"When sipariş iptal edilir","stepMatchArguments":[]},{"pwStepLine":16,"gherkinStepLine":13,"keywordType":"Outcome","textWithKeyword":"Then stok iade edilir","stepMatchArguments":[]}]},
  {"pwTestLine":19,"pickleLine":16,"tags":["@domain:orders","@layer:ui","@risk:low"],"steps":[{"pwStepLine":20,"gherkinStepLine":17,"keywordType":"Context","textWithKeyword":"Given sayfa açılır","stepMatchArguments":[]},{"pwStepLine":21,"gherkinStepLine":18,"keywordType":"Outcome","textWithKeyword":"Then tablo görünür","stepMatchArguments":[]}]},
  {"pwTestLine":24,"pickleLine":21,"tags":["@domain:orders","@layer:ui","@risk:low"],"steps":[{"pwStepLine":25,"gherkinStepLine":22,"keywordType":"Context","textWithKeyword":"Given veri yok","stepMatchArguments":[]}]},
  {"pwTestLine":28,"pickleLine":25,"tags":["@domain:orders","@layer:ui","@risk:low","@manual"],"steps":[{"pwStepLine":29,"gherkinStepLine":26,"keywordType":"Context","textWithKeyword":"Given operatör ekranı açar","stepMatchArguments":[]},{"pwStepLine":30,"gherkinStepLine":27,"keywordType":"Outcome","textWithKeyword":"Then fiş yazdırılır","stepMatchArguments":[]}]},
  {"pwTestLine":35,"pickleLine":36,"tags":["@domain:orders","@layer:api","@risk:medium","@ticket:QA-2"],"steps":[{"pwStepLine":36,"gherkinStepLine":31,"keywordType":"Action","textWithKeyword":"When tutar \"0\" girilir","stepMatchArguments":[]},{"pwStepLine":37,"gherkinStepLine":32,"keywordType":"Outcome","textWithKeyword":"Then istek reddedilir","stepMatchArguments":[]}]},
  {"pwTestLine":40,"pickleLine":37,"tags":["@domain:orders","@layer:api","@risk:medium","@ticket:QA-2"],"steps":[{"pwStepLine":41,"gherkinStepLine":31,"keywordType":"Action","textWithKeyword":"When tutar \"10.001\" girilir","stepMatchArguments":[]},{"pwStepLine":42,"gherkinStepLine":32,"keywordType":"Outcome","textWithKeyword":"Then istek reddedilir","stepMatchArguments":[]}]},
]; // bdd-data-end
