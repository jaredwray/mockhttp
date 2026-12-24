# Contributing to MockHTTP

Thank you for helping improve MockHTTP. A small example that shows the problem helps us test a fix.

Anyone can open an issue. Only maintainers and trusted collaborators can open pull requests.
[Read why Jared changed how he accepts open source contributions](https://jaredwray.com/blog/open-source-contributions).

## How to Contribute

Report suspected vulnerabilities privately. Follow the [security policy](SECURITY.md).

For everything else, [search existing issues](https://github.com/jaredwray/mockhttp/issues) first.
If someone already reported the problem, add your findings there.
Otherwise, [open an issue](https://github.com/jaredwray/mockhttp/issues/new/choose).

- **Report a bug.** Give the package and runtime versions. Include the smallest example or steps that reproduce the problem. Tell us what you expected and what happened. Include a sample request and the mock response. Remove tokens, cookies, and private headers.
- **Request a feature.** Describe your goal, what you tried, and where the current behavior falls short. Show the result you need.
- **Improve the documentation.** Link to the page or section. Suggest a correction.
- **Share a diagnosis.** Add a possible cause or a test that fails. You do not need to prepare a patch.
- **Verify a fix.** Run the example again. Tell us which version you tested and what happened.

Remove credentials and private data from all examples and logs.

We credit contributors in issues, pull requests, and release notes. We usually release fixes and features once a month.

## Pull Requests for Collaborators

1. Create a branch for the change.
2. Run `corepack enable` to use the pnpm version from `package.json`.
3. Run `pnpm install`.
4. Run `pnpm test`.
5. For documentation changes, run `pnpm website:build` to update the OpenAPI specification and the Docula site. Docula requires Node.js `^22.19.0 || >=24`. CI uses Node.js 24. The MockHTTP runtime requires Node.js `>=22.19.0`.
6. For a bug fix, check that the test fails before the fix and passes afterward.
7. Open a pull request. Link the relevant issue. Explain the change and how you verified it.
8. Address review feedback. Resolve conflicts. Make sure all required checks pass before merge.

# Code of Conduct

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all project discussions.
