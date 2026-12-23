---
title: How to find slow requests in a HAR file
description: Rank the requests in a HAR file by what fixing them would save, then read the timings to see whether the server, the network or the file size is to blame.
card: Rank what a page loads and see why the worst request is slow.
updated: 2026-12-23
---
Sort the requests by how long they took, then look at where the slowest one spent that time. If it mostly waited for the server, fix the server. If it mostly downloaded, the file is too big or the connection is too slow. Analysor does both steps in one command:

```sh
npx analysor roi capture.har --top 3
```

## Record the page

1. Open the page, press F12 and choose **Network**.
2. Reload, or do the thing that feels slow. Keep the panel open while it happens.
3. In Chrome, use the download arrow above the list. In Firefox, right-click the list and choose **Save All As HAR**.

Record the slow moment itself. A chat that takes long to answer will not show up in a recording of the page loading.

## Rank the requests

This is a real recording of a two-minute visit with 31 requests:

```output
slow 3-12
```

The typical request took 325 ms, and one took 19.15 s. That is the one to work on. Making images smaller would have changed nothing here.

Analysor gives each request a score out of 100. It weighs these signs:

| Sign | Weight |
| --- | --- |
| How much slower it is than the typical request | 40% |
| How long the server took to answer | 25% |
| How much it transfers | 15% |
| Its share of the whole recording | 10% |
| Text sent without compression | 5% |
| The same address loaded more than once | 5% |

The savings it prints are measured against the typical request, so read them as an upper limit.

## Read the reason

| Analysor says | What happened | What to try |
| --- | --- | --- |
| Backend Bottleneck (Long TTFB) | The server took most of the time to send its first byte | Slow database queries, calls to other services, caching |
| Slow Network Transfer | The download itself was slow | A server closer to the visitor, or a smaller response |
| Oversized Payload | The response is about 1 MB or more | Smaller images, less data per page, loading it later |
| Uncompressed Asset | Text was sent at full size | Turn on gzip or Brotli |
| Redundant Duplicate | The same address was loaded again | Cache the answer, or ask only once |
| Mixed (Multiple Issues) | Several of these at once | Start with the largest one |

## Read the timings yourself

Every request in a HAR file has a `timings` object. All values are in milliseconds, and `-1` means the step did not apply.

| Field | Time spent |
| --- | --- |
| `blocked` | Waiting in the browser for a free connection |
| `dns` | Looking up the server's address |
| `connect` | Opening the connection, including `ssl` |
| `ssl` | Setting up encryption |
| `send` | Sending the request |
| `wait` | Waiting for the server's first byte |
| `receive` | Downloading the response |

In the example, `wait` was 18.93 of the 19.15 seconds.

You can also list the slowest requests with nothing but Node.js:

```sh
node -e "JSON.parse(require('fs').readFileSync('capture.har')).log.entries.sort((a,b)=>b.time-a.time).slice(0,5).forEach(e=>console.log(Math.round(e.time)+' ms',e.request.url))"
```

## Look at the gaps

A page can be slow while no request is. If one request starts only after another has finished, their times add up. Open the waterfall and look for steps and empty stretches:

```sh
npx analysor view capture.har --open
```

An empty stretch means nothing was loading. Either the person was reading, or the page was busy with something a HAR file does not show.

## What a HAR file cannot tell you

A HAR file is one visit, in one browser, on one connection. Record it a few times before you trust a small difference. It also says nothing about how long scripts ran or how long the page took to draw. For those, use the Performance panel in your browser.

When you have fixed something, record again and [compare the two files](../compare-har-files/).
