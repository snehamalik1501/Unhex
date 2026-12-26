# Unhex

Review an npm project's TypeScript dependencies using a saved local CLI report.

1. In the built Unhex project, run `node dist/cli.js editor "<project-folder>"`. For the bundled example use `npm.cmd run editor:report`.
2. Open that single project folder in VS Code. For the example, open **storefront**. The folder must be trusted.
3. Expand **Unhex · Packages** in Explorer. Hover over the quoted package name in an import. Expand a dependency and select a file to jump to its source.
4. Use **Unhex: Open Dependency Graph** or **Unhex: Preview Fix** from the Command Palette. The storefront demo has a proposed change at `src/cart.ts:4`. A preview shows one expression at a time. Review remaining imports, dependency declarations and tests separately.
5. After edits, save your changes and regenerate the report. Use **Unhex: Reload Report** if it does not refresh automatically.

Version 1 reads `.unhex/editor.json`. It does not run workspace commands, install packages, edit files or contact a service. The CLI produces a static analysis snapshot. A suggested replacement still needs verification.
