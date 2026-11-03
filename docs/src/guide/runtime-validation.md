---
title: Runtime Validation | Guide
description: Pair Cluster Types with Zod, ArkType or Valibot schemas, and use a lint rule to catch the writes where the validation was forgotten.
outline: [2, 3]
---

# Runtime Validation

[Cluster Types](cluster-types) describe your documents to TypeScript, but types disappear at runtime.  
A request body, a `JSON.parse` or an `as` cast can still send a document with the wrong shape to your cluster, and a coding agent in a hurry will happily write one.

The answer is a runtime schema, that you write once and use for two things:

- **the types**: your `DocDef` is derived from the schema, so both always agree.
- **the validation**: every document goes through the schema before it is written.

Then a lint rule acts as a safety net, and catches the writes where the validation was forgotten.

## Derive your documents from a schema

Describe each document with your validator and infer its type from the schema.  
Then pass that type to `DocDef`:

::: code-group

```ts [Zod]
import { z } from 'zod';
import { connect, DocDef } from '@cbjsdev/cbjs';

export const Book = z.object({
  title: z.string(),
  authors: z.array(z.string()),
  quater_sales: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});

export type Book = z.infer<typeof Book>;

type MyClusterTypes = {
  store: {
    library: {
      books: [ DocDef<`book::${string}`, Book> ];
    };
  };
};
```

```ts [ArkType]
import { type } from 'arktype';
import { connect, DocDef } from '@cbjsdev/cbjs';

export const Book = type({
  title: 'string',
  authors: 'string[]',
  quater_sales: ['number', 'number', 'number', 'number'],
});

export type Book = typeof Book.infer;

type MyClusterTypes = {
  store: {
    library: {
      books: [ DocDef<`book::${string}`, Book> ];
    };
  };
};
```

:::

Validate the document right before writing it.  
The validation returns the document typed by the schema, which is exactly what the collection expects:

::: code-group

```ts [Zod]
const book = Book.parse(input);
await collection.insert('book::001', book);
```

```ts [ArkType]
const book = Book.assert(input);
await collection.insert('book::001', book);
```

:::

::: tip
If your schema transforms values (a `transform` in Zod, a morph in ArkType), the stored document is the output of the schema.  
`z.infer<typeof Book>` and `typeof Book.infer` both give you the output type, so they are the right ones to pass to `DocDef`.
:::

## Catch forgotten validations

A schema only helps when the write goes through it.  
Forgetting one is easy, especially when coding agents write a lot of the code, and code review won't always notice. A lint rule is a cheap safety net for that.

We don't publish this rule as a package: it depends on your validator and on your naming conventions, and your coding agent can write it in a few minutes.  
What matters is the specification. Here is the one we recommend.

### What the rule accepts

The written value must be the validation call itself, or a `const` initialized by it in the same function, before the write.  
It applies to whole documents and to sub-document values alike.

```ts
// ✅ The validation call is the written document
await collection.insert(bookId, Book.parse(input));

// ✅ A const initialized by the validation call, in the same function, before the write
const book = Book.parse(input);
await collection.upsert(bookId, book);
```

Everything else is reported:

```ts
// ❌ Not validated
await collection.insert(bookId, input);

// ❌ A `let` can be reassigned between the validation and the write
let book = Book.parse(input);
await collection.replace(bookId, book);

// ❌ The caller may have validated the document... or not
async function saveBook(book: Book) {
  await collection.upsert(bookId, book);
}

// ❌ Sub-document values are checked too
await collection.mutateIn(bookId).replace('title', input.title);
```

The rule is strict on purpose.  
It only accepts what it can check by reading a few lines of code, so a reassignment or a careless caller doesn't go unnoticed.  
In practice, it moves the validation right next to the write, which is where you want it.

### What the rule covers

- `insert`, `upsert` and `replace` on a collection.
- `insert` and `replace` inside a transaction: `ctx.insert(collection, key, doc)` and `ctx.replace(doc, content)`.
- Sub-document mutations that write a value: `insert`, `upsert`, `replace`, `arrayAppend`, `arrayPrepend`, `arrayInsert` and `arrayAddUnique`, whether chained (`collection.mutateIn(key).upsert(path, value)`) or classic (`MutateInSpec.upsert(path, value)`).

`remove`, `increment` and `decrement` don't write a value, so the types are enough: Cbjs only lets you `remove` an optional property or an array element.

SQL++ statements (`INSERT`, `UPDATE`, `UPSERT`) are not covered: review them by hand.

### Validate sub-document values

Validate the value with the schema of its path:

::: code-group

```ts [Zod]
await collection
  .mutateIn('book::001')
  .replace('title', Book.shape.title.parse(input));
```

```ts [ArkType]
await collection
  .mutateIn('book::001')
  .replace('title', Book.get('title').assert(input));
```

:::

For nested objects and array elements, export their schema and compose the document from it: `Author.parse(input)` reads better than a path into `Book`.

The rule doesn't check that you picked the schema of the right path.  
Cbjs catches most mistakes there: if the type of the validated value doesn't match the type of the path, it is a compile error.

### What the rule can't catch

The rule is here to help you remember the validation, not to guarantee that your documents are valid.  
It checks that a validation call is there, not what it validates.

When you write a single value with a sub-document mutation, its schema knows nothing about the rest of the document.  
Some constraints are out of reach:

- cross-field refinements, like an end date that must come after a start date.
- discriminated unions where one field changes what another must contain, like a `type` that decides the shape of a `payload`.
- array length or uniqueness constraints, like a maximum number of authors.

When a write touches one of these, read the document, validate the whole result and `replace` it with its CAS.

### How the rule recognizes a validation

Oxlint plugins don't have access to the types, so the rule recognizes a validation by the shape of the call:

| Validator       | Validation call                                         | Shape                                                      |
|-----------------|---------------------------------------------------------|------------------------------------------------------------|
| Zod             | `Book.parse(input)`, `await Book.parseAsync(input)`     | `parse` or `parseAsync` method, one argument               |
| ArkType         | `Book.assert(input)`                                    | `assert` method, one argument                              |
| Valibot         | `v.parse(Book, input)`                                  | `parse` function, the document is the second argument      |
| Standard Schema | your own helper, e.g. `validate(Book, input)`           | `validate` function, the document is the second argument   |

Zod's `Book.safeParse(input)` and ArkType's `Book(input)` return the errors instead of throwing: they don't count as a validation.  
Standard Schema's `~standard.validate` returns a result object, not the document. Wrap it in a helper that throws, and have the rule accept that helper.

Collections are recognized by name too: `collection`, any name ending with `Collection`, and `.collection(...)` calls.  
ESLint with typescript-eslint has access to the types, so the rule can recognize collections by their type instead, at the cost of a slower lint.

### Prompt for your coding agent

Replace the bracketed parts and paste it to your agent:

```text
Write a lint rule named `require-validated-write` for [ESLint | Oxlint JS plugins], with its tests.

Goal: catch the writes to Couchbase where we forgot to validate the value with a [Zod | ArkType | Valibot] schema.

Writes to check:
- `insert`, `upsert` and `replace` on a collection: the document is the second argument.
- `insert` inside a transaction, `ctx.insert(collection, key, doc)`: the document is the third argument.
- `replace` inside a transaction, `ctx.replace(doc, content)`: the document is the second argument.
- Sub-document mutations `insert`, `upsert`, `replace`, `arrayAppend`, `arrayPrepend`, `arrayInsert` and `arrayAddUnique`: the value is the second argument. Check them both when chained after `.mutateIn(key)` (`collection.mutateIn(key).upsert(path, value).replace(path, value)`, including through a `const` holding the chain) and in the classic form (`MutateInSpec.upsert(path, value)`).
Don't report sub-document `remove`, `increment` and `decrement`: they don't write a value.
Collections are recognized by name: `collection`, any name ending with `Collection`, and `.collection(...)` calls.
Transaction contexts are recognized by name: `ctx` and `attempt`.

A validation call is [`schema.parse(value)` or `schema.parseAsync(value)` | `schema.assert(value)` | `v.parse(schema, value)`].
The schema can be any expression, including a sub-schema like [`Book.shape.title` | `Book.get('title')` | `Book.entries.title`].

Accept the written value only when it is:
1. a validation call, or
2. an identifier bound to a `const` initialized with a validation call, declared before the write, in the same function as the write, or
3. a `MutateInMacro` member, e.g. `MutateInMacro.Cas`.
Ignore `await`, parentheses and TypeScript wrappers (`as`, `satisfies`, `!`) around the value.

Report everything else, including object literals, `let` and `var` variables, function parameters, variables declared in an outer function and aliases of a validated `const`.

Write at least one valid and one invalid test case for each of these points, for whole documents and for sub-document values.
```

::: tip
Adding the rule to an existing codebase? Set it to `error`, and to `warn` for a list of existing files that you shrink over time.  
New code gets the safety net from day one.
:::

## Start from your existing data

You already have data in production, but no schema?  
The SQL++ `INFER` statement samples the documents of a collection and returns their structure:

```sql
INFER `store`.`library`.`books` WITH { "sample_size": 1000 };
```

It is a good starting point, but not a finished schema:

- it doesn't detect discriminated unions.
- it only sees a sample, so a rare field may be missing.
- it sees values, not intent: an ISO date or an enum is just a `string`.

Turning it into good schemas is a job for your coding agent, under your review.  
If your agent can't reach your cluster, the [Couchbase MCP server](https://github.com/couchbase/mcp-server-couchbase) gives it a tool that runs `INFER`.

The most valuable step is the last one: check the schemas against real documents.  
A KV sampling scan picks random documents without requiring any index (Couchbase Server 7.6 and later):

::: code-group

```ts [Zod]
import { SamplingScan } from '@cbjsdev/cbjs';

const documents = await collection.scan(new SamplingScan(1000));

for (const { id, content } of documents) {
  const result = Book.safeParse(content);

  if (!result.success) {
    console.log(id, result.error.message);
  }
}
```

```ts [ArkType]
import { type } from 'arktype';
import { SamplingScan } from '@cbjsdev/cbjs';

const documents = await collection.scan(new SamplingScan(1000));

for (const { id, content } of documents) {
  const result = Book(content);

  if (result instanceof type.errors) {
    console.log(id, result.summary);
  }
}
```

:::

A document that fails is either a mistake in the schema, or a bad document in your cluster.  
Both are worth knowing about 😉

### Prompt for your coding agent

```text
Write the Cluster Types of our Couchbase cluster for Cbjs (@cbjsdev/cbjs), with one [Zod | ArkType] schema per document type.

For each collection:
1. Run `INFER` on the collection to get the structure of its documents.
2. Sample 1000 documents with a KV sampling scan (`collection.scan(new SamplingScan(1000))`) to see their keys and real values.
3. Write one schema per document type, infer its type, and declare it with a `DocDef` keyed by a template literal, e.g. DocDef<`book::${string}`, Book>.
4. Validate every sampled document against its schema. When one fails, decide whether the schema or the document is wrong. Fix the schema, and list the documents you think are wrong.

INFER doesn't detect discriminated unions: when documents share a field like `type` or `status` with a few distinct values, check whether they are variants and model them as a union.
Use the documents' values to spot enums, dates and identifiers that INFER reports as plain strings.

End with the list of decisions you weren't sure about, so I can review them.
```
