import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'test-results/**'] },
  { files: ['**/*.{ts,tsx}'], extends: [tseslint.configs.recommended] },
);
