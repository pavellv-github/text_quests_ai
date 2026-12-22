module.exports = {
  root: true,
  env: { es2022: true, node: true, jest: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  overrides: [
    { files: ['*.ts', '*.tsx'], parser: '@typescript-eslint/parser' },
    { files: ['*.js'], rules: { 'no-undef': 'error' } },
  ],
  rules: {
    'no-debugger': 'error',
    'no-dupe-keys': 'error',
    'no-duplicate-imports': 'error',
    'no-unreachable': 'error',
  },
};
