import codeCoverageTask from '@cypress/code-coverage/task';
import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:5173',
  },
  component: {
    devServer: {
      framework: 'react',
      bundler: 'vite',
    },
    setupNodeEvents(on, config) {
      const registerCodeCoverage = codeCoverageTask.default || codeCoverageTask;
      registerCodeCoverage(on, config);
      return config;
    },
  },
});
