// Generated from: features\merchant-ui.feature
import { test } from "../../lib/fixtures.ts";

test.describe('Admin satıcılar ekranı', () => {

  test('Admin satıcılar listesini görür', { tag: ['@domain:merchants', '@layer:ui', '@risk:low', '@ui:admin', '@smoke'] }, async ({ Given, When, Then, adminMerchants, adminSession }) => { 
    await Given('admin panele giriş yapmış', null, { adminSession }); 
    await When('satıcılar sayfasını açar', null, { adminMerchants }); 
    await Then('seed satıcıları doğrulama durumlarıyla listelenir', null, { adminMerchants }); 
  });

  test.describe('Satıcılar doğrulama durumuna göre filtrelenir', () => {

    test('Example #1', { tag: ['@domain:merchants', '@layer:ui', '@risk:low', '@ui:admin'] }, async ({ Given, When, Then, adminMerchants, adminSession }) => { 
      await Given('admin panele giriş yapmış', null, { adminSession }); 
      await When('satıcılar sayfasında "yes" doğrulama filtresini uygular', null, { adminMerchants }); 
      await Then('listedeki tüm satıcıların durumu "Doğrulanmış" olur', null, { adminMerchants }); 
    });

    test('Example #2', { tag: ['@domain:merchants', '@layer:ui', '@risk:low', '@ui:admin'] }, async ({ Given, When, Then, adminMerchants, adminSession }) => { 
      await Given('admin panele giriş yapmış', null, { adminSession }); 
      await When('satıcılar sayfasında "no" doğrulama filtresini uygular', null, { adminMerchants }); 
      await Then('listedeki tüm satıcıların durumu "Doğrulanmamış" olur', null, { adminMerchants }); 
    });

  });

  test('Admin satıcıyı panelden doğrular', { tag: ['@domain:merchants', '@layer:ui', '@risk:medium', '@ui:admin'] }, async ({ Given, When, Then, And, adminLayout, adminMerchants, adminSession, apiPool, world }) => { 
    await Given('admin panele giriş yapmış', null, { adminSession }); 
    await And('senaryoya özel doğrulanmamış bir satıcı var', null, { apiPool, world }); 
    await When('satıcılar sayfasında satıcıyı doğrular', null, { adminMerchants, world }); 
    await Then('"Satıcı doğrulandı" başarı mesajı gösterilir', null, { adminLayout }); 
    await And('satıcının durumu "Doğrulanmış" olur ve "Doğrula" butonu görünmez', null, { adminMerchants, world }); 
  });

  test('Doğrulanmış satıcı için doğrulama aksiyonu sunulmaz', { tag: ['@domain:merchants', '@layer:ui', '@risk:low', '@ui:admin'] }, async ({ Given, When, Then, adminMerchants, adminSession }) => { 
    await Given('admin panele giriş yapmış', null, { adminSession }); 
    await When('satıcılar sayfasını açar', null, { adminMerchants }); 
    await Then('doğrulanmış 1 ve 3 numaralı satıcıların satırında "Doğrula" butonu yoktur', null, { adminMerchants }); 
  });

});

// == technical section ==

test.use({
  $test: [({}, use) => use(test), { scope: 'test', box: true }],
  $uri: [({}, use) => use('features\\merchant-ui.feature'), { scope: 'test', box: true }],
  $bddFileData: [({}, use) => use(bddFileData), { scope: "test", box: true }],
});

const bddFileData = [ // bdd-data-start
  {"pwTestLine":6,"pickleLine":6,"tags":["@domain:merchants","@layer:ui","@risk:low","@ui:admin","@smoke"],"steps":[{"pwStepLine":7,"gherkinStepLine":7,"keywordType":"Context","textWithKeyword":"Given admin panele giriş yapmış","stepMatchArguments":[]},{"pwStepLine":8,"gherkinStepLine":8,"keywordType":"Action","textWithKeyword":"When satıcılar sayfasını açar","stepMatchArguments":[]},{"pwStepLine":9,"gherkinStepLine":9,"keywordType":"Outcome","textWithKeyword":"Then seed satıcıları doğrulama durumlarıyla listelenir","stepMatchArguments":[]}]},
  {"pwTestLine":14,"pickleLine":20,"tags":["@domain:merchants","@layer:ui","@risk:low","@ui:admin"],"steps":[{"pwStepLine":15,"gherkinStepLine":14,"keywordType":"Context","textWithKeyword":"Given admin panele giriş yapmış","stepMatchArguments":[]},{"pwStepLine":16,"gherkinStepLine":15,"keywordType":"Action","textWithKeyword":"When satıcılar sayfasında \"yes\" doğrulama filtresini uygular","stepMatchArguments":[{"group":{"start":21,"value":"\"yes\"","children":[{"start":22,"value":"yes","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]},{"pwStepLine":17,"gherkinStepLine":16,"keywordType":"Outcome","textWithKeyword":"Then listedeki tüm satıcıların durumu \"Doğrulanmış\" olur","stepMatchArguments":[{"group":{"start":33,"value":"\"Doğrulanmış\"","children":[{"start":34,"value":"Doğrulanmış","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]}]},
  {"pwTestLine":20,"pickleLine":21,"tags":["@domain:merchants","@layer:ui","@risk:low","@ui:admin"],"steps":[{"pwStepLine":21,"gherkinStepLine":14,"keywordType":"Context","textWithKeyword":"Given admin panele giriş yapmış","stepMatchArguments":[]},{"pwStepLine":22,"gherkinStepLine":15,"keywordType":"Action","textWithKeyword":"When satıcılar sayfasında \"no\" doğrulama filtresini uygular","stepMatchArguments":[{"group":{"start":21,"value":"\"no\"","children":[{"start":22,"value":"no","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]},{"pwStepLine":23,"gherkinStepLine":16,"keywordType":"Outcome","textWithKeyword":"Then listedeki tüm satıcıların durumu \"Doğrulanmamış\" olur","stepMatchArguments":[{"group":{"start":33,"value":"\"Doğrulanmamış\"","children":[{"start":34,"value":"Doğrulanmamış","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]}]},
  {"pwTestLine":28,"pickleLine":26,"tags":["@domain:merchants","@layer:ui","@risk:medium","@ui:admin"],"steps":[{"pwStepLine":29,"gherkinStepLine":27,"keywordType":"Context","textWithKeyword":"Given admin panele giriş yapmış","stepMatchArguments":[]},{"pwStepLine":30,"gherkinStepLine":28,"keywordType":"Context","textWithKeyword":"And senaryoya özel doğrulanmamış bir satıcı var","stepMatchArguments":[]},{"pwStepLine":31,"gherkinStepLine":29,"keywordType":"Action","textWithKeyword":"When satıcılar sayfasında satıcıyı doğrular","stepMatchArguments":[]},{"pwStepLine":32,"gherkinStepLine":30,"keywordType":"Outcome","textWithKeyword":"Then \"Satıcı doğrulandı\" başarı mesajı gösterilir","stepMatchArguments":[{"group":{"start":0,"value":"\"Satıcı doğrulandı\"","children":[{"start":1,"value":"Satıcı doğrulandı","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]},{"pwStepLine":33,"gherkinStepLine":31,"keywordType":"Outcome","textWithKeyword":"And satıcının durumu \"Doğrulanmış\" olur ve \"Doğrula\" butonu görünmez","stepMatchArguments":[{"group":{"start":17,"value":"\"Doğrulanmış\"","children":[{"start":18,"value":"Doğrulanmış","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"},{"group":{"start":39,"value":"\"Doğrula\"","children":[{"start":40,"value":"Doğrula","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]}]},
  {"pwTestLine":36,"pickleLine":35,"tags":["@domain:merchants","@layer:ui","@risk:low","@ui:admin"],"steps":[{"pwStepLine":37,"gherkinStepLine":36,"keywordType":"Context","textWithKeyword":"Given admin panele giriş yapmış","stepMatchArguments":[]},{"pwStepLine":38,"gherkinStepLine":37,"keywordType":"Action","textWithKeyword":"When satıcılar sayfasını açar","stepMatchArguments":[]},{"pwStepLine":39,"gherkinStepLine":38,"keywordType":"Outcome","textWithKeyword":"Then doğrulanmış 1 ve 3 numaralı satıcıların satırında \"Doğrula\" butonu yoktur","stepMatchArguments":[{"group":{"start":12,"value":"1"},"parameterTypeName":"int"},{"group":{"start":17,"value":"3"},"parameterTypeName":"int"},{"group":{"start":50,"value":"\"Doğrula\"","children":[{"start":51,"value":"Doğrula","children":[{}]},{"children":[{}]}]},"parameterTypeName":"string"}]}]},
]; // bdd-data-end