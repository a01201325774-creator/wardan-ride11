// ESLint (flat config) — وردان رايد v30
// الهدف: أخطاء حقيقية بس (متغيرات مش مستخدمة، إعادة تعريف، كود ميت)
// مش قواعد ذوق.

export default [
  {
    files: ['js/**/*.js', 'tests/**/*.mjs', 'scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        location: 'readonly',
        history: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        Notification: 'readonly',
        FileReader: 'readonly',
        Image: 'readonly',
        AudioContext: 'readonly',
        caches: 'readonly',
        self: 'readonly',
        clients: 'readonly',
        L: 'readonly',
        process: 'readonly',
        confirm: 'readonly',
        alert: 'readonly',
        prompt: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
        URL: 'readonly',
        Blob: 'readonly',
        CustomEvent: 'readonly',
        requestAnimationFrame: 'readonly',
        HTMLElement: 'readonly',
        indexedDB: 'readonly',
        performance: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-undef': 'error',
      'no-redeclare': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-unreachable': 'error',
      'no-const-assign': 'error',
      'no-self-assign': 'error',
      'no-cond-assign': 'error',
      'no-fallthrough': 'error',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'eqeqeq': ['warn', 'smart'],
      'no-var': 'warn'
    }
  }
];
