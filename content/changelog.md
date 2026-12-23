## [Unreleased]

## [1.2.0] - 2026-12-23

### Added

- The README shows screenshots of the Summary, Requests, Waterfall and Diff views and of `analysor roi`.

### Changed

- The Chrome extension and the README use the Analysor logo, the same waterfall bars as the web UI's tab icon.
- Large captures are no longer rejected by a fixed size or entry-count limit when loading, importing, or converting them.

### Fixed

- `analysor view` opens an edited capture even when its filename and size stay the same.
- The MCP server's bundled dependencies no longer contain known security vulnerabilities.
- Redact In-Place in `analysor view` now also updates the stored archive, so sanitized secrets no longer come back when the capture is reopened.

## [1.1.0] - 2026-11-28

### Added

- Storage asks before deleting a capture or pruning old ones.
- What's New opens once after an update, and any time from the header or the command palette.

### Changed

- The security scan reports each secret once with a count and a severity (high, medium or low), most harmful first, so totals are lower than before. Language, theme and similar preference cookies are ignored.
- The MCP tool `query_requests` leaves out dev noise by default, so its totals match the other tools. Pass `excludeNoise: false` to include it.

### Fixed

- A local app's own API calls on another port are shown instead of being hidden as noise.
- Waterfall zoom buttons no longer work in reverse.
- Esc closes every dialog.
- Statuses read 2xx, 4xx, 5xx and "No response" instead of "2s" and "-1s".
- Uploading the same file twice reuses the stored capture.
- Hosts show their port, so services on one machine can be told apart.
- The receive phase in the waterfall no longer uses the error color.
- The developer panel is left out of the published package.

## [1.0.0] - 2026-11-25

### Added

- First npm release: web UI, `analysor` CLI and `analysor-mcp` server.
