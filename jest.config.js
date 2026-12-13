module.exports = {
  projects: [
    {
      displayName: 'logic',
      testEnvironment: 'node',
      roots: ['<rootDir>/src/lib'],
      testMatch: ['**/__tests__/**/*.test.ts'],
      transform: {
        '^.+\\.tsx?$': ['ts-jest', { tsconfig: { rootDir: '.', isolatedModules: true, module: 'commonjs', target: 'es2022', esModuleInterop: true, jsx: 'react' } }],
      },
      moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
    },
  ],
};
