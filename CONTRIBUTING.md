# Contributing to RustPDF

You can help by reporting a PDF that renders incorrectly, improving a guide, testing a release, or changing code.

## Report a problem

[Search existing issues](https://github.com/badgujarkunal93-blip/rustpdf/issues) first. If you [open a new issue](https://github.com/badgujarkunal93-blip/rustpdf/issues/new), include your operating system, RustPDF version, the tool you used, the steps you took, and what you expected to happen.

For PDF bugs, try reproducing the problem with a small document made from dummy data. Check filenames, metadata, screenshots and logs for private information before sharing them. Never post passwords or signing keys.

## Make a change

1. Fork RustPDF and clone your fork.
2. Create a branch from the current `main` with a descriptive name, such as `git switch -c fix/page-order`.
3. Follow the [desktop build instructions](README.md#build-from-source) or the [Android build guide](android/README.md#build-on-windows).
4. Keep your change focused. For a bug fix, add a regression test when possible.

## Check your work

| Area | What to check |
| --- | --- |
| Rust or shared PDF engine | Run `cargo test --locked` from the repository root. For export changes, reopen the output and check page order, content and the original file. |
| Android | Build the debug app using the Android guide. Try the affected workflow on a device or emulator and record the Android version. |
| Interface | Check the affected view at a narrow window width or on a small screen. Include before and after screenshots using sample data. |
| Documentation | Preview the Markdown, follow edited links and check that each image is included in the commit. |

## Open a pull request

Target `main`. Describe the problem, explain the change, link any related issue and list the checks you ran. Mention any platforms you could not test so reviewers know where help is needed.
