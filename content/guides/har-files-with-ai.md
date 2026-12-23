---
title: Analyze HAR files with Claude Code, Cursor or OpenCode
description: Connect a HAR file MCP server to your AI assistant, so it can rank, search and compare network recordings itself instead of reading a huge file.
card: Let your assistant ask for the numbers instead of pasting a file.
updated: 2026-12-23
---
Connect Analysor to your assistant as an MCP server. Your assistant can then rank, search and compare HAR files with 11 tools, and only reads the answers. In Claude Code that takes one command:

```sh
claude mcp add analysor -- npx -y analysor mcp
```

Then ask about a file by its path:

> Why is the chat slow? The recording is captures/slow-chat.har

## Why not paste the file into the chat

HAR files are long. A small recording with 31 requests and no response bodies is already 78 KB of JSON. With bodies, a file can grow to many megabytes, which is more than an assistant can read at once.

With MCP, the assistant asks for what it needs. Ranking the same recording returns about 2 KB:

```output
agent
```

This is shortened to the most useful fields.

## Connect your assistant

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

Any other assistant that can start a local MCP server works too. Give it the command `npx -y analysor mcp`.

## Questions to ask

| You ask | The tool that answers |
| --- | --- |
| Which request should I fix first? | `get_roi_analysis` |
| Show me every request that failed | `query_requests` |
| What did the login request send and get back? | `inspect_request` |
| What changed between before.har and after.har? | `compare_archives` |
| Is it safe to share this file? | `security_scan` |

The [docs list all 11 tools](../../docs/#the-11-tools).

## What your assistant can see

Analysor runs on your machine, but your assistant may not. It sees whatever it asks for, which can include login headers, and may send that to its AI provider. If the recording comes from a real account, [mask its tokens first](../share-har-file-safely/).
