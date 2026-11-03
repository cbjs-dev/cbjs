---
title: Migrate from couchbase | Guide
description: Replace the official Couchbase Node.js SDK with Cbjs in a few minutes. Same native binary, same API, plus TypeScript inference.
outline: [2, 3]
---

# Migrate from `couchbase`

Cbjs is a drop-in replacement for the official library.  
It ships the same native binary and exposes the same API, so your existing code keeps working.  
Most projects migrate in a few minutes.

## 1. Swap the package

::: code-group

```bash [npm]
npm uninstall couchbase
npm install @cbjsdev/cbjs
```

```bash [yarn]
yarn remove couchbase
yarn add @cbjsdev/cbjs
```

```bash [pnpm]
pnpm remove couchbase
pnpm add @cbjsdev/cbjs
```

```bash [bun]
bun remove couchbase
bun add @cbjsdev/cbjs
```

:::

The package that is specific to your platform is downloaded during the install process, exactly like with the official library.

## 2. Update your imports

Replace every `'couchbase'` import with `'@cbjsdev/cbjs'`.

```ts
// Before
import { connect, DocumentNotFoundError } from 'couchbase';

// After
import { connect, DocumentNotFoundError } from '@cbjsdev/cbjs';
```

Cbjs has no default export.  
If you import the whole namespace, use a namespace import:

```ts
// Before
import couchbase from 'couchbase';

// After
import * as couchbase from '@cbjsdev/cbjs';
```

::: warning
Cbjs is ESM native, there is no CommonJS build.  
From a CommonJS module, load it with a dynamic import: `const { connect } = await import('@cbjsdev/cbjs');`
:::

## 3. Check the runtime changes

Cbjs fixes a few unsound behaviors of the official library.  
They are all listed in [runtime changes](runtime-changes), each with a "You are affected if" line.  
It only takes a minute to read, and most projects are not affected at all.

## 4. Run your test suite

Without any type parameter, `connect` returns a cluster that accepts any keyspace and any document, like the official library does.  
Your code compiles and runs as before 👌

## 5. Opt in to Cluster Types

This is where the magic starts ✨  
Describe your documents with [Cluster Types](cluster-types) and Cbjs infers the return type of your KV operations:

```ts twoslash
import { connect, DocDef } from '@cbjsdev/cbjs';

type MyClusterTypes = {
  store: {
    library: {
      books: [ DocDef<
        `book::${string}`,
        {
          title: string;
          authors: string[];
          quater_sales: [number, number, number, number];
        }
      > ]
    };
  };
};

// @errors: 2304 2554
// ---cut-before---
const cluster = await connect<MyClusterTypes>('couchbase://localhost');
const collection = cluster.bucket('store').scope('library').collection('books');

const { content: book } = await collection.get('book::001');
//               ^?
```

&nbsp;
&nbsp;
&nbsp;
&nbsp;

You don't have to describe your whole cluster on day one.  
Start with the keyspaces you touch the most, and use `DefaultClusterTypes` to keep the rest untyped. See [incremental adoption](cluster-types#incremental-adoption) to learn more.

## Going further

- Avoid flaky integration tests with our [testing cheat sheet](test-with-couchbase).
- Discover everything Cbjs adds on top of the official library in [Features](features).
- If something doesn't work as expected, open [an issue](https://github.com/cbjs-dev/cbjs/issues) or ask in [GitHub Discussions](https://github.com/cbjs-dev/cbjs/discussions).
