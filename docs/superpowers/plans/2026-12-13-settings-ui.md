# Personal Pet shell implementation plan
1. Settings: test first; restructure the settings shell, navigation and styles; preserve page state and handlers. Verify layout at 330, 600 and 850 logical px and contrast in both themes.
2. Native tray: test first; group and relabel only. Retain the original window actions and checked state.
3. Motion: test first; add a cancellable 150ms transition to the settings region alone. Do not animate with reduced motion. Keep the single-file bundle.
4. Assemble on aa9496d; run the complete test suite, check types, build and use the standalone file in Chromium. Do not push or deploy. Mark native Windows checks separately.
