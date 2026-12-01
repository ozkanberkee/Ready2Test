// ŞABLON — Ready2Test/_shared/templates/eslint.config.mjs → <hub>/<test_dir>/eslint.config.mjs
// test-standards §12 (kod kalitesi) + §4.13 / §5.4 (ince step'ler) kurallarını derleme zamanında zorlar.
// Dev dependency: eslint, typescript-eslint, eslint-plugin-playwright.
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

/** Step dosyalarında yasak: URL/path, doğrudan HTTP, servis örnekleme, sayfa adresine doğrudan gitme. */
const URL_LITERAL = String.raw`/^(https?:\/\/|\/(api|admin|v\d+)\b)/`;
const stepRules = [
  {
    selector: `Literal[value=${URL_LITERAL}]`,
    message: 'Step içinde URL/path yazılmaz — route servis ya da page object içinde durur (test-standards §4.5, §4.13).',
  },
  {
    selector: `TemplateElement[value.raw=${URL_LITERAL}]`,
    message: 'Step içinde URL/path yazılmaz — route servis ya da page object içinde durur (test-standards §4.5, §4.13).',
  },
  {
    selector: "CallExpression[callee.property.name=/^(get|post|put|patch|delete|fetch|head)$/][callee.object.property.name='request']",
    message: 'Step içinde doğrudan HTTP çağrısı yapılmaz (page.request / request.*) — bir XxxService metodu kullanılır (test-standards §4.4, §4.13).',
  },
  {
    selector: "CallExpression[callee.property.name=/^(get|post|put|patch|delete|fetch|head)$/][callee.object.name='request']",
    message: 'Step içinde doğrudan HTTP çağrısı yapılmaz — bir XxxService metodu kullanılır (test-standards §4.4, §4.13).',
  },
  {
    selector: "CallExpression[callee.property.name='newContext']",
    message: "Step içinde APIRequestContext/BrowserContext açılmaz — fixture'dan alınır (test-standards §4.6).",
  },
  {
    selector: 'NewExpression[callee.name=/(Service|Client)$/]',
    message: "Step içinde servis örneklenmez — fixture parametresi olarak alınır (test-standards §4.6).",
  },
  {
    // Yalnızca page.goto(...) — page object'lerin kendi goto() metotları serbest.
    selector: "CallExpression[callee.property.name='goto'][callee.object.name='page']",
    message: 'Step içinde sayfa adresine doğrudan gidilmez — page object metodu kullanılır (test-standards §5.4).',
  },
];

export default tseslint.config(
  { ignores: ['node_modules/', '.features-gen/', 'playwright-report/', 'test-results/', 'reports/'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    plugins: { playwright },
    rules: {
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-force-option': 'error',
      'playwright/no-conditional-in-test': 'error',
      // Assertion'lar Then step'lerinde; spec dosyaları bddgen üretimi olduğu için kapalı.
      'playwright/expect-expect': 'off',
    },
  },
  {
    files: ['steps/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...stepRules] },
  },
);
