module.exports = {
  preset: "jest-expo",
  setupFiles: ["./jest.setup.js"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1", "^@assets/(.*)$": "<rootDir>/assets/$1" },
  testMatch: ["<rootDir>/__tests__/**/*.test.ts?(x)"],
};
