# Contributing to TrueQuad FPV

All experience levels are welcome. A detailed test from a phone or an explanation of a confusing control can be just as useful as code.

## Good first contributions

- Try the settings editor in portrait and landscape. Include the screen size and a screenshot if text, units or a control becomes hard to reach.
- Compare one label, dependency or range with the [tagged upstream sources](tuning/README.md). Include the exact version and source link.
- Reproduce a flight behavior on two frames, record the inputs and explain what changes. Distinguish simulator measurements from physical measurements.
- Improve an exercise by adding a prediction, a controlled change and a way to check it on a graph.

## Report a problem

[Open an issue](https://github.com/stavanashejao/TrueQuad-FPV/issues/new) with the commit, device, OS and browser or WebView version. Include the map, frame, controller model, flight mode and steps to reproduce. Describe expected and observed behavior. For input problems include the controller type and whether the symptom survives a reset. Remove private information from logs and screenshots.

## Send a change

1. Fork the repository. Create a branch for a single change.
2. Install Node 24, run `npm ci` and start the web app with `npm run dev`.
3. Add a regression test for a fix. Keep physics independent of frame rate, use explicit units and document approximations. For a new setting, show its source, dependencies and measured effect, or label it as reference only.
4. Run `npm run check-source`. For UI changes check a phone-sized viewport and keyboard input. For controller changes check neutral input, pause and disconnect.
5. Open a pull request with the motivation, test results, limitations and screenshots or traces where useful. State which devices you actually tested.

Keep the project focused on offline, recreational simulation. Exclude real flight-controller connections, hardware commands and deployable tunes. Do not submit signing keys, credentials, generated packages or personal flight data. Include source and license information for any new asset or upstream adaptation. Contributions must be compatible with the [project license](LICENSE) and [third-party notices](public/THIRD-PARTY.txt).
