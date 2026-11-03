---
title: FAQ
description: Answers about Cbjs, the Couchbase SDK for Node.js and TypeScript. Compatibility with the official library, migration and testing.
titleTemplate: A modern Couchbase SDK for Node.js & TypeScript.
---

# Frequently Asked Questions

## What is the difference between `couchbase` and `@cbjsdev/cbjs` ?

Cbjs is basically `couchbase` plus thousands of lines of TypeScript on top of it.  
There are also a few runtime additions, like [chainable sub-doc operation](./services/kv#chainable-sub-doc-operations) or [`throwOnSpecError`](./services/kv#throw-on-spec-error).

## Can I just replace `couchbase` with `@cbjsdev/cbjs` ?

Yes. Make sure you don't fall in one of the edge cases documented [here](./runtime-changes) and you'll be good.  
The [migration guide](./migrate) walks you through it.

## How is it tested ?

All the tests of the official library have been implemented.  
They have been ported to `vitest` to guarantee their isolation and migrated to TypeScript.  
Hundreds of tests and thousands of assertions have been added to not only test the runtime behavior but also test the function signatures and overall, the types.  

Cbjs is tested on GitHub Actions against Couchbase Server 7.2, 7.6 and 8.0.

## Will Cbjs keep up with the official library ?

Yes. Each release of the official library is analyzed and brought into Cbjs, and Cbjs ships the same native binary.  
Learn more in [Can you rely on Cbjs ?](./why#can-you-rely-on-cbjs)

