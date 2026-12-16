module.exports = {
    // other Jest configurations...
    preset: "ts-jest",
    moduleFileExtensions: [
        "js",
        "json",
        "ts"
    ],
    rootDir: "./",
    modulePaths: [
        "<rootDir>"
    ],
    testRegex: ".*\\.spec\\.ts$",
    transform: {
        "^.+\\.(t|j)s$": "ts-jest"
    },
    collectCoverageFrom: [
        "**/*.(t|j)s"
    ],
    coverageDirectory: "../coverage",
    testEnvironment: "node",
    reporters: [
        'default',
        ['jest-html-reporter', {
            pageTitle: 'Renewals Test Report',
            outputPath: 'renewal-test-report.html',
            includeFailureMsg: true,
            includeSuiteFailure: true,
        }],
    ],
};
