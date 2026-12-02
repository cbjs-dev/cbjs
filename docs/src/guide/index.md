---
title: Getting Started | Guide
description: Install Cbjs, the Couchbase SDK for Node.js and TypeScript, and connect to your cluster.
---

# Getting Started

## Overview

Cbjs is a modern Couchbase client for JS runtimes.

You can learn more about the rationale behind the project in the [Why Cbjs](./why) section.

## Adding Cbjs to Your Project

::: code-group

```bash [npm]
npm install @cbjsdev/cbjs
```

```bash [yarn]
yarn add @cbjsdev/cbjs
```

```bash [pnpm]
pnpm add @cbjsdev/cbjs
```

```bash [bun]
bun add @cbjsdev/cbjs
```
:::

:::tip
Cbjs requires Node.js 22 or later.
:::

## Connect to cluster

To start using Cbjs you must first connect to your Couchbase cluster.
Couchbase recommend that you use the same connection across your application.
One way to do this is to export your cluster connection.

```ts
// cluster.ts
export const cluster = connect('couchbase://localhost');
```

## Community

If you have questions or need help, reach out to the community in [GitHub Discussions](https://github.com/cbjs-dev/cbjs/discussions).
