---
title: How to compare two HAR files
description: Record a page before and after a change, compare both HAR files, and see which requests got faster, slower, lighter or heavier. With real numbers from five phases.
card: Prove what each change did, and catch what quietly got worse.
updated: 2026-12-23
---
Record the page before your change and again after it, in the same way both times. Then compare the two files:

```sh
npx analysor diff before.har after.har
```

You get the totals of both, and a list of every request that was added, removed or changed.

```output
compare 4-7
```

## Record both files the same way

A comparison is only as fair as its recordings. Keep these the same:

- **The steps.** Same page, same clicks, same account.
- **The cache.** Turn on **Disable cache** in the Network panel both times, or leave it off both times.
- **The connection.** Choose the same throttling setting. Your real connection changes from minute to minute.
- **The number of tries.** Record three times and use the middle one. One lucky run proves nothing.

## What counts as a change

Analysor matches requests by their method and address. It ignores parameters that only prevent caching, such as `_` and `timestamp`. A matched request counts as changed when one of these is true:

- Its status is different.
- Its time moved by at least 100 ms and 25%.
- Its size moved by at least 512 bytes and 10%.

If your build puts a hash in file names, a new version of a file has a new address. It then shows up as one removed and one added request.

## A real example: five phases of this website

We recorded this website on a simulated slow connection after each round of work:

```phases
```

Read the whole row, because one number can hide the rest:

- **Fewer requests is not the goal.** Putting all code in one file removed requests, but the longest one grew, and the page gained almost nothing.
- **The number of requests can go up while the page gets faster.** Splitting the code again added requests, and the longest one got much shorter.
- **A single request can get slower while the page gets faster.** In the last phase everything loads together and shares the connection, so the longest file took longer. Nothing waits for it any more, so everything arrived sooner.

You can [see each phase in 3D](../../#compare).

## Compare in the web UI

Open the UI, drop both files in, and choose **Diff**:

```sh
npx analysor view --open
```

## Compare in a script

Add `--json` to get the numbers for a build step:

```sh
npx analysor diff before.har after.har --json
```

The result has `baseline` and `current` totals, `addedCount`, `removedCount` and `changedCount`, and the full lists.

Not sure what to change first? [Find the slow requests](../find-slow-requests/).
