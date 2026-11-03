---
title: Why Cbjs | Guide
description: Why Cbjs exists, how it compares to the official Couchbase Node.js SDK, and why you can rely on it.
---

# Why Cbjs

## Seeking a greater DX

We love Couchbase products.  
When we use them, we want to have a great experience, we want to feel some magic.

### Powerful TypeScript integration

By adding path autocompletion, Cbjs increases your velocity, reduce the risk of typing errors while making future changes in document structure easier to manage.

The same goes for the names of buckets, scopes and collections. No more guessing no more constant.  
Autocompletion also means faster onboarding as the discovery for the keyspaces is right there, in your IDE.

When retrieving a document, the thought of having the type inferred from the key you passed felt so natural, and having the values type checked when mutating a document also felt really good !

Cbjs solves all of that for you using TypeScript.

### A guardrail for coding agents

Coding agents now write a good share of our code. They are fast, but they get things wrong with confidence: a field that doesn't exist, a collection that was renamed, a property left out.

With Cbjs, these mistakes are compile errors.  
The agent reads them and fixes its code before the mistake reaches your cluster.

Types disappear at runtime though. To check documents when they are written, pair them with a schema, and catch the forgotten validations with a lint rule, see [Runtime Validation](runtime-validation).

### Integration tests

We know the pain of integration tests with a database.

You have to create the database structure before a single test can start and if you forget to clear the data after each test, your next test result may very well be wrong.  
Running tests concurrently required more a complex setup, resulting in increased difficulties.

The dream would be to create the keyspace involved in your test on demand, but also somehow isolate it so two tests using the same keyspace can run concurrently.

Cbjs do that for you transparently when using vitest.

## Cbjs vs `couchbase`

Cbjs is the official library plus a thick layer of TypeScript.

|                                                  | `couchbase` | Cbjs |
|--------------------------------------------------|:-----------:|:----:|
| Official native binary                           | ✅          | ✅   |
| Official API                                     | ✅          | ✅   |
| ESM native                                       | ❌          | ✅   |
| KV return type inferred from the document key    | ❌          | ✅   |
| Document path autocompletion                     | ❌          | ✅   |
| Typed bucket, scope and collection names         | ❌          | ✅   |
| Chainable sub-document operations                | ❌          | ✅   |
| Isolated integration tests with vitest           | ❌          | ✅   |
| Typed HTTP client for the management API         | ❌          | ✅   |

Ready to switch? Follow the [migration guide](migrate).

## Can you rely on Cbjs ?

Swapping your database client is a serious decision, we know.  
Here is why it's a safe one.

### The engine is the official one

Cbjs ships the very same native binary as the official library.  
The code talking to your cluster is the code Couchbase maintains.

### We follow every official release

Each release of the official library is analyzed and brought into Cbjs.  
Bug fixes and new server features land in Cbjs too, with types on top.

### Tested against real clusters

All the tests of the official library have been ported to vitest, and hundreds more have been added to test the types.  
Every change runs against Couchbase Server 7.2, 7.6 and 8.0.

### The way back stays short

Cbjs keeps the official API, and the additions are opt-in.  
If you ever need to go back to `couchbase`, you only have to rewrite the parts using Cbjs exclusive features.
