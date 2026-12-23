---
title: How to remove tokens from a HAR file before you share it
description: Chrome removes cookies and the Authorization header from a HAR file, but tokens in addresses, bodies and other headers stay. Find them and mask them before sharing.
card: See what Chrome removes, what it leaves, and mask the rest.
updated: 2026-12-23
---
Scan the file for credentials, download a masked copy, and send that copy instead of the original:

```sh
npx analysor scan capture.har
npx analysor view capture.har --open
```

The first command lists what it found. The second one opens the file in your browser. Choose **Redact** there, open the arrow beside the blue button and pick **Download Sanitized Copy Only**. You get a copy with those values masked, and your original stays as it was. Analysor runs on your machine and doesn't upload the file.

## Why a HAR file is sensitive

A HAR file records what your browser sent and received. That can include the cookies and tokens that keep you signed in. Someone who has them may be able to use your account without your password.

## What Chrome removes, and what it leaves

Since version 130, Chrome exports a "sanitized" HAR file by default. [Its documentation](https://developer.chrome.com/docs/devtools/network/reference) names three headers that it leaves out. Everything else is still in the file:

| Where a credential can be | Removed by Chrome's default export |
| --- | --- |
| `Cookie` and `Set-Cookie` headers | Yes |
| `Authorization` header | Yes |
| Other headers, such as `X-API-Key` | Not listed |
| Tokens in the address, such as `?access_token=` | Not listed |
| Tokens in request and response bodies | Not listed |

We put made-up tokens in those last three places, with no cookies and no `Authorization` header in the file, and scanned it:

```output
leftovers 3,8-13
```

If you chose **Export HAR (with sensitive data)**, cookies and login headers are in the file too. Other browsers and tools have their own rules, so scan their files as well.

## Check what no scanner can know

The scan looks for credentials. It does not look for names, email addresses, messages or other personal details, and it can miss a credential in an unusual format. Before you send the file:

1. Search it for your name, your email address and your company's name.
2. Record only the steps that show the problem. A shorter recording holds less.
3. Use a test account if you have one.
4. Send it privately, not in a public issue or chat.
5. Sign out afterwards. On most sites that ends the session in the file.

## If you use an online tool

Some HAR viewers read the file inside your browser, and some upload it. Check which one you have before you drop a file in: open the Network tab and watch whether a request carries your file away.
