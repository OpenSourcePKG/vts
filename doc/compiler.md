# SchemaCompiler

`SchemaCompiler` is an optional addition: it compiles a schema into closures that validate valid data 2–6x faster.
Nothing changes for code that does not call it — the schema classes and their `validate()` are untouched.

```typescript
import {SchemaCompiler, SchemaErrors, Vts} from 'vts';

const userSchema = Vts.object({
  name: Vts.string(),
  roles: Vts.array(Vts.string())
});

const errors: SchemaErrors = [];

if (SchemaCompiler.validate(userSchema, data, errors)) {
  // data is typed like with userSchema.validate()
}
```

## Same results as validate()

The compiled check is only a shortcut for valid data: it returns true only where `validate()` returns true.
Everything else — invalid data, schema classes the compiler does not know (subclasses, own schemas) — is
validated by the schema itself, so the result and the error list are always the ones of `validate()`.
Invalid data is therefore validated twice and is not faster.

## Schemas must not change after compiling

Compiling caches the structure of a schema. To make sure it cannot go stale, the compiler freezes everything
it took the structure from: the schema objects, the item map of `Vts.object()` and the list of `Vts.or()`.
Changing them afterwards throws a `TypeError` (strict mode) instead of validating against the old structure.

Not frozen and read on every call:

- schema options (`strict`, `ignoreAdditionalItems`, `test`, `description`)
- enum objects passed to `Vts.enum()`

`extend()` creates new schema objects, so extending a compiled schema keeps working. Schemas that are
changed at runtime must not be compiled — just keep calling their `validate()`.

## Arrays

| `arrays` | walks | speed (100 objects) |
|---|---|---|
| `'exact'` (default) | all own enumerable keys, like `ArraySchema` | ~2x |
| `'index'` | indices `0..length-1` only | ~4x |

`'index'` does not check own non-index properties of an array (`list.extra = 1`). `JSON.parse()` never
creates them and `JSON.stringify()` does not send them, so for JSON data both modes give the same result.
The mode is chosen per schema, where it is defined, before its first use:

```typescript
export const UserListSchema = SchemaCompiler.prepare(Vts.object({
  list: Vts.array(userSchema)
}), {arrays: 'index'});
```

A schema is compiled once; compiling it again with another mode throws.

## API

| Method | |
|---|---|
| `SchemaCompiler.compile(schema, options?)` | returns the `CompiledSchema` (cached per schema object) |
| `SchemaCompiler.prepare(schema, options?)` | compiles and returns the schema itself |
| `SchemaCompiler.validate(schema, data, errors, options?)` | like `schema.validate()`, compiled on first use |
| `CompiledSchema.validate(data, errors, options?)` | like `schema.validate()` |
| `CompiledSchema.check(data, options?)` | same result, without errors |

## Tests

```bash
npx tsx tests/compiler.ts            # differential test against validate(), both array modes
npx tsx tests/compilerBenchmark.ts   # validate() vs. compiled
```
