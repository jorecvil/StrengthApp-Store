const js = require('@eslint/js');

module.exports = [
  js.configs.recommended,
  {
    files: ['www/js/**/*.js', 'tests/**/*.{js,mjs}', 'scripts/**/*.{js,mjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        STORE_KEY: 'readonly',
        BACKUP_PREFIX: 'readonly',
        DB_SCHEMA_VERSION: 'readonly',
        MAX_IMPORT_BYTES: 'readonly',
        console: 'readonly',
        localStorage: 'readonly',
        setTimeout: 'readonly',
        encodeURIComponent: 'readonly',
        decodeURIComponent: 'readonly',
        parseFloat: 'readonly',
        parseInt: 'readonly',
        isNaN: 'readonly',
        Date: 'readonly',
        Math: 'readonly',
        JSON: 'readonly',
        Array: 'readonly',
        Object: 'readonly',
        Set: 'readonly',
        Map: 'readonly',
        String: 'readonly',
        Boolean: 'readonly',
        Error: 'readonly',
        URL: 'readonly',
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        Blob: 'readonly',
        FileReader: 'readonly',
        URLSearchParams: 'readonly',
        structuredClone: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        performance: 'readonly',
        Promise: 'readonly',
        Capacitor: 'readonly',
        require: 'readonly',
        process: 'readonly',
        __dirname: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'eqeqeq': 'error',
      'no-console': 'off',
      'no-alert': 'error',
      'no-undef': 'error',
      'no-redeclare': 'off'
    }
  }
];
