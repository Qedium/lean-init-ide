import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'public/wasm-lean4/**',
      'public/vendor/**',
      'public/sw.js',
      'scripts/assets/**',
      '.wrangler/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: false }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression > LogicalExpression.callee > MemberExpression',
          message:
            '禁止 (a ?? obj.method)() / (a || obj.method)() 直接调用：会剥离 this 接收者，请改用三元表达式分别调用。',
        },
        {
          selector: 'CallExpression > ConditionalExpression.callee > MemberExpression',
          message:
            '禁止 (cond ? a : obj.method)() 直接调用：会剥离 this 接收者，请改用 cond ? a() : obj.method()。',
        },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', 'src/sw/sw.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/unbound-method': ['error', { ignoreStatic: true }],
    },
  },
  {
    files: ['src/runtime/**/*.ts', 'src/runtime/**/*.mjs'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../components',
                '../components/**',
                '../views',
                '../views/**',
                '../../components',
                '../../components/**',
                '../../views',
                '../../views/**',
              ],
              message:
                'runtime 层不得反向依赖 components/ 或 views/，请把共享类型或纯逻辑下沉到 runtime/。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    // 共享模块同时被 Node 构建脚本、Service Worker 与 Vitest 引用。
    files: ['src/**/*.mjs'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['functions/**/*.ts'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.serviceworker, ReadableStream: 'readonly' },
    },
  },
  {
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/sw/sw.ts'],
    languageOptions: { globals: globals.serviceworker },
  },
);
