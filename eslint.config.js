import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

/**
 * Komponenten, die nur in JSX vorkommen (`<App />`), gelten für no-unused-vars sonst als
 * unbenutzt – diese Regel meldet sie als benutzt (wie react/jsx-uses-vars, ohne das Plugin).
 */
const jsxUsesVars = {
  create: context => ({
    JSXOpeningElement(node) {
      let name = node.name;
      while (name.type === 'JSXMemberExpression') name = name.object;
      if (name.type === 'JSXIdentifier' && /^[A-Z]/.test(name.name)) context.sourceCode.markVariableAsUsed(name.name, node);
    },
  }),
};

export default [
  { ignores: ['node_modules/', 'test-results/', 'playwright-report/', 'dist/', 'dist-e2e/', 'coverage/'] },
  js.configs.recommended,
  {
    // App-Code: ES-Module, gebündelt von Vite
    files: ['js/**/*.js', 'js/**/*.jsx'],
    languageOptions: {
      ecmaVersion: 2025, sourceType: 'module',
      globals: { ...globals.browser, __APP_VERSION__: 'readonly', __APP_COMMIT__: 'readonly', __APP_BUILT__: 'readonly' },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { local: { rules: { 'jsx-uses-vars': jsxUsesVars } }, 'react-hooks': reactHooks },
    rules: {
      'local/jsx-uses-vars': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    // Edge Functions laufen in Deno (Supabase)
    files: ['supabase/functions/**/*.js'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: { ...globals.browser, Deno: 'readonly' } },
  },
  {
    // Werkzeuge und Tests laufen in Node
    files: ['*.config.js', 'tests/**/*.js', 'scripts/**/*.js'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
];
