## Get started

You need [Node.js](https://nodejs.org) 20 or newer. This opens the web UI without installing anything for good:

```sh
npx analysor view --open
```

Drop a HAR file into the page and you are looking at your first recording. To keep the commands around, install them:

```sh
npm install -g analysor
```

That gives you `analysor`, the command line tool, and `analysor-mcp`, the server for AI assistants.

### Make a recording

A HAR file is a recording of everything a page loads. Every browser can save one:

1. Open the page, press F12 and choose **Network**.
2. Reload the page, or do the thing that feels slow.
3. In Chrome, use the download arrow above the list. In Firefox, right-click the list and choose **Save All As HAR**.

A recording can hold your cookies, tokens and personal data. [Scan it](#share-a-recording-safely) before you send it to anyone.

## Web UI

```sh
analysor view --open
analysor view capture.har --open
```

The page runs at `http://localhost:5176`. Use `--port` to change that.

| View | What it answers |
| --- | --- |
| Summary | How many requests, how heavy, how slow, and what failed? |
| Requests | Which request should I look at first? Press **High ROI** to put the worst on top. |
| Waterfall | When did each request start, and where are the gaps? |
| Diff | What changed between two recordings? |

Press `?` for the keyboard shortcuts, or `Ctrl K` (`Cmd K` on a Mac) for the command palette.

## Command line

Every command takes a file, or the id of a recording you imported.

| Command | What it does |
| --- | --- |
| `analysor summary <file>` | Shows totals, status codes, domains and the slowest requests |
| `analysor roi <file> --top 5` | Ranks requests by how much fixing them would help |
| `analysor diff <before> <after>` | Lists what got faster, slower, lighter or heavier |
| `analysor scan <file>` | Looks for passwords, tokens and other credentials |
| `analysor view [file] --open` | Opens the web UI |
| `analysor import <file> --tag <tag>` | Keeps a recording in this folder |
| `analysor list` | Lists the recordings kept in this folder |
| `analysor delete <id>` | Deletes one |
| `analysor prune --keep 10` | Deletes all but the newest ones |
| `analysor convert <file> [output]` | Turns the extension's JSON into a HAR file |

Run `analysor help` for the full list. Add `--json` to an analysis command to use its numbers in a script:

```sh
analysor roi capture.har --top 1 --json
```

### Compare the phases of your work

Record the page before you start, then again after each change, always in the same way. Compare any two:

```sh
analysor diff before.har after-compression.har
analysor diff after-compression.har after-fonts.har
```

A request counts as changed when its status is different, when its time moved by at least 100 ms and 25%, or when its size moved by at least 512 bytes and 10%. [The guide](../guides/compare-har-files/) shows how to record both files fairly.

### Share a recording safely

```sh
analysor scan capture.har
```

The scan finds likely credentials in headers, cookies, addresses and bodies. It does not look for names, addresses or other personal details, so check those yourself. In the web UI, choose **Redact**, open the arrow and pick **Download Sanitized Copy Only** to get a copy with the credentials masked. [The guide](../guides/share-har-file-safely/) shows what Chrome already removes and what it leaves.

## AI assistants

Analysor speaks MCP, so an assistant can rank, search and compare recordings itself. Your assistant sees whatever it asks for, which can include login headers, and may send it to its AI provider.

### Claude Code

```sh
claude mcp add analysor -- npx -y analysor mcp
```

### Cursor

Save this as `.cursor/mcp.json` in your project:

```json
{
  "mcpServers": {
    "analysor": {
      "command": "npx",
      "args": ["-y", "analysor", "mcp"]
    }
  }
}
```

### OpenCode

Save this as `opencode.json` in your project:

```json
{
  "mcp": {
    "analysor": {
      "type": "local",
      "command": ["npx", "-y", "analysor", "mcp"]
    }
  }
}
```

### Other assistants

Any assistant that can start a local MCP server works. Give it the command `npx -y analysor mcp`.

### The 11 tools

| Tool | What it does |
| --- | --- |
| `get_archive_summary` | Totals, timings, status codes, and the slowest and largest requests |
| `get_roi_analysis` | Ranks requests by impact and says why each one is slow |
| `query_requests` | Finds requests by status, domain, type, time, size or text |
| `inspect_request` | Opens one request: headers, cookies, timings and bodies |
| `analyze_waterfall` | Gives a health score and lists slow servers, slow connections and missing compression |
| `compare_archives` | Lists added, removed and changed requests between two recordings |
| `security_scan` | Finds exposed credentials |
| `list_archives` | Lists the recordings kept in the folder |
| `import_archive` | Keeps a recording |
| `manage_storage` | Deletes, tags or prunes recordings |
| `open_in_ui` | Opens the web UI for you |

## Chrome extension

The extension records a visit without DevTools open. It is a developer preview, so you load it by hand:

1. Download the code from [GitHub](https://github.com/AhmedNAgy25/analysor).
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `extension` folder.

To record, press the Analysor icon, then **Start Recording**. Do what you want to measure and press **Stop & Save**. The file lands in your downloads, ready to open in Analysor.

It records cookies and login headers too, so scan the file before you share it.

## Files and storage

Analysor opens `.har`, `.har.gz`, a `.zip` with one HAR file in it, and the extension's `.json`.

Imported recordings stay in `.analysor/archives` inside the folder where you ran the command. Analysor doesn't upload them. If you use Git, add `.analysor` to your `.gitignore`.

An AI assistant sees the recordings of the folder it was started in. It can also open any file you give it the path to.
