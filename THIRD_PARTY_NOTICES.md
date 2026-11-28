# Third-Party Notices

## TaskerHealthConnect

Parts of the Health Connect access layer in
`android/app/src/main/java/com/zami/wellmind/health/` (`HealthConnectRepository.kt`,
`WellMindHealthPermissions.kt`) were ported from
[TaskerHealthConnect](https://github.com/RafhaanShah/TaskerHealthConnect). A full copy of that project used to be
vendored under `src/components/WellMind-User/Insight-Page/TaskerHealthConnect-main/` and was removed in the
offline restoration, because it was not compiled or referenced by the build.

```
MIT License

Copyright (c) 2022 Rafhaan Shah

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fonts

DM Sans (via `@fontsource-variable/dm-sans`) is licensed under the SIL Open Font License 1.1.

Other npm dependencies are listed in `package.json` with their own licenses.
