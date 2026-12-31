module.exports = {
  preset: "jest-expo",
  modulePaths: ["<rootDir>/node_modules"],
  setupFiles: ["./jest.setup.js"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1", "^@assets/(.*)$": "<rootDir>/assets/$1" },
  testMatch: ["<rootDir>/__tests__/**/*.test.ts?(x)"],
};
