import {CompiledSchemaArrayMode} from '../src/compiler/compiledSchema.js';
import {SchemaCompiler} from '../src/compiler/schemaCompiler.js';
import {Schema, SchemaErrors} from '../src/schema.js';
import {ObjectSchemaOptions} from '../src/schemas/objectSchema.js';
import {StringSchema} from '../src/schemas/stringSchema.js';
import {Vts} from '../src/vts.js';

const rng = (_seed: number): () => number => {
  let a = _seed % 2147483647 || 1;

  return (): number => {
    a = a * 48271 % 2147483647;
    return (a - 1) / 2147483646;
  };
};

let successCnt = 0;
let failCnt = 0;

const expect = (_name: string, _result: boolean): void => {
  if (_result) {
    successCnt += 1;
  } else {
    console.error(`ERR: ${_name}`);
    failCnt += 1;
  }
};

const throwsTypeError = (_fn: () => unknown): boolean => {
  try {
    _fn();
  } catch (e) {
    return e instanceof TypeError;
  }

  return false;
};

const pick = <T>(_r: () => number, _list: T[]): T => _list[Math.floor(_r() * _list.length)];

enum Color {
  red = 'red',
  green = 'green'
}

enum Level {
  low = 0,
  high = 1
}

interface Gen {
  sample: () => unknown;
  schema: Schema<unknown>;
}

const KEYS = ['a', 'b', 'c', 'type', 'list', 'x', 'toString', 'constructor'];

const genSchema = (_r: () => number, _depth: number): Gen => {
  if (_depth <= 0 || _r() < 0.35) {
    return pick<() => Gen>(_r, [
      (): Gen => ({sample: () => 'abc', schema: Vts.string()}),
      (): Gen => ({sample: () => pick(_r, ['ab', 'abcdef']), schema: Vts.string({test: (_s) => _s.length < 4})}),
      (): Gen => ({sample: () => pick(_r, ['2026-01-01', 'nope']), schema: Vts.dateString()}),
      (): Gen => ({sample: () => pick(_r, [1, 2.5, Number.NaN, Infinity]), schema: Vts.number()}),
      (): Gen => ({sample: () => _r() < 0.5, schema: Vts.boolean()}),
      (): Gen => ({sample: () => null, schema: Vts.null()}),
      (): Gen => ({sample: () => undefined, schema: Vts.undefined()}),
      (): Gen => ({sample: () => pick(_r, [1, 'x', null, {}]), schema: Vts.unknown()}),
      (): Gen => ({sample: () => pick(_r, [new Date(), new Date('x')]), schema: Vts.date()}),
      (): Gen => ({sample: () => new Error('e'), schema: Vts.error()}),
      (): Gen => ({sample: () => /x/u, schema: Vts.regexp()}),
      (): Gen => ({sample: () => true, schema: Vts.true()}),
      (): Gen => ({sample: () => 'fix', schema: Vts.equal('fix')}),
      (): Gen => ({sample: () => pick(_r, ['red', 'green', 'blue']), schema: Vts.enum(Color)}),
      (): Gen => ({sample: () => pick(_r, [0, 1, 2, 'low']), schema: Vts.enum(Level)}),
      (): Gen => ({sample: () => new Map(), schema: Vts.instanceof(Map)})
    ])();
  }

  return pick<() => Gen>(_r, [
    (): Gen => {
      const e = genSchema(_r, _depth - 1);
      return {sample: () => Array.from({length: Math.floor(_r() * 4)}, e.sample), schema: Vts.array(e.schema)};
    },
    (): Gen => {
      const a = genSchema(_r, _depth - 1);
      const b = genSchema(_r, _depth - 1);
      return {sample: () => (_r() < 0.5 ? a : b).sample(), schema: Vts.or([a.schema, b.schema])};
    },
    (): Gen => {
      const v = genSchema(_r, _depth - 1);
      return {
        sample: () => ({k1: v.sample(), [_r() < 0.1 ? 'bad' : 'k2']: v.sample()}),
        schema: Vts.object2(Vts.string({test: (_k) => _k !== 'bad'}), v.schema)
      };
    },
    (): Gen => {
      const items: Record<string, Schema<unknown>> = {};
      const samplers: Record<string, () => unknown> = {};
      const n = 1 + Math.floor(_r() * 4);

      for (let i = 0; i < n; i += 1) {
        const key = pick(_r, KEYS);
        const g = genSchema(_r, _depth - 1);
        const kind = _r();

        if (kind < 0.25) {
          items[key] = Vts.optional(g.schema);
        } else if (kind < 0.35) {
          items[key] = Vts.discriminator(g.schema);
        } else {
          items[key] = g.schema;
        }

        samplers[key] = g.sample;
      }

      const options = pick<ObjectSchemaOptions | undefined>(_r, [
        undefined,
        {objectSchema: {strict: false}},
        {objectSchema: {ignoreAdditionalItems: true}}
      ]);

      return {
        sample: (): unknown => {
          const out: Record<string, unknown> = {};

          for (const [key, s] of Object.entries(samplers)) {
            if (_r() < 0.9) {
              out[key] = s();
            }
          }

          return out;
        },
        schema: Vts.object(items, options)
      };
    }
  ])();
};

const mutate = (_r: () => number, _value: unknown, _arrayExtras: boolean): unknown => {
  if (_r() < 0.03) {
    return pick(_r, [1, 'x', null, undefined, [], {}, true, new Date(), /y/u]);
  }

  if (Array.isArray(_value)) {
    const list = _value.map((_v) => mutate(_r, _v, _arrayExtras));

    if (_r() < 0.03) {
      const sparse: unknown[] = [...list];
      sparse.length += 2;

      if (_arrayExtras) {
        (sparse as unknown as Record<string, unknown>).extra = pick(_r, [1, 'x']);
      }

      return sparse;
    }

    return list;
  }

  if (_value !== null && typeof _value === 'object' && _value.constructor === Object) {
    const out: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(_value)) {
      out[k] = mutate(_r, v, _arrayExtras);
    }

    if (_r() < 0.05) {
      out[pick(_r, ['extra', 'toString', 'a'])] = 1;
    }

    if (_r() < 0.03) {
      return Object.assign(Object.create({inherited: 1}) as object, out);
    }

    return out;
  }

  return _value;
};

const run = (_fn: () => boolean): boolean | 'throws' => {
  try {
    return _fn();
  } catch {
    return 'throws';
  }
};

const differential = (_seed: number, _arrays: CompiledSchemaArrayMode): void => {
  const arrayExtras = _arrays === 'exact';
  const r = rng(_seed);
  let mismatchCnt = 0;
  let validCnt = 0;
  let invalidCnt = 0;

  for (let s = 0; s < 1500; s += 1) {
    const gen = genSchema(r, 4);
    const compiled = SchemaCompiler.compile(gen.schema, {arrays: _arrays});

    for (let d = 0; d < 20; d += 1) {
      const data = mutate(r, gen.sample(), arrayExtras);
      const callOptions = pick<ObjectSchemaOptions | undefined>(r, [
        undefined,
        undefined,
        {objectSchema: {strict: false}},
        {objectSchema: {ignoreAdditionalItems: true}}
      ]);

      const expectedErrors: SchemaErrors = [];
      const expected = run(() => gen.schema.validate(data, expectedErrors, callOptions));
      const actualErrors: SchemaErrors = [];
      const actual = run(() => compiled.validate(data, actualErrors, callOptions));

      if (expected === 'throws' && actual === true) {
        continue;
      }

      if (actual !== expected || JSON.stringify(actualErrors) !== JSON.stringify(expectedErrors) ||
        run(() => compiled.check(data, callOptions)) !== expected) {
        console.error(`ERR: seed ${_seed}, arrays ${_arrays}, schema ${s}, data ${d}`, expected, actual);
        mismatchCnt += 1;
      } else if (expected === true) {
        validCnt += 1;
      } else {
        invalidCnt += 1;
      }
    }
  }

  expect(`differential seed ${_seed}, arrays ${_arrays}`, mismatchCnt === 0 && validCnt > 3000 && invalidCnt > 3000);
};

for (const seed of [4242, 1, 77, 9001, 31337]) {
  differential(seed, 'exact');
  differential(seed, 'index');
}

const frozenItems: Record<string, Schema<unknown>> = {a: Vts.string()};
const frozenObject = Vts.object(frozenItems);
const frozenTypes: Schema<unknown>[] = [Vts.string()];

SchemaCompiler.compile(frozenObject);
SchemaCompiler.compile(Vts.or(frozenTypes));

expect('frozen object items', throwsTypeError(() => {
  frozenItems.b = Vts.number();
}));
expect('frozen object schema', throwsTypeError(() => {
  (frozenObject as unknown as Record<string, unknown>)._schemaItems = {};
}));
expect('frozen or types', throwsTypeError(() => frozenTypes.push(Vts.number())));
expect('extend of a compiled schema', SchemaCompiler.validate(frozenObject.extend({b: Vts.number()}), {a: 'x', b: 1}, []));

const liveOptions = {objectSchema: {strict: true}};
const liveObject = SchemaCompiler.compile(Vts.object({}, liveOptions));

expect('live options before', !liveObject.validate([], []));
liveOptions.objectSchema.strict = false;
expect('live options after', liveObject.validate([], []));

const liveEnumValues: Record<string, string> = {a: 'A'};
const liveEnum = SchemaCompiler.compile(Vts.enum(liveEnumValues));

expect('live enum before', !liveEnum.validate('B', []));
liveEnumValues.b = 'B';
expect('live enum after', liveEnum.validate('B', []));

const liveStringOptions: {test?: (_s: string) => boolean;} = {};
const liveString = SchemaCompiler.compile(Vts.string(liveStringOptions));

expect('live string test before', liveString.validate('x', []));
liveStringOptions.test = (_v): boolean => _v === 'y';
expect('live string test after', !liveString.validate('x', []));

class EvenSchema extends Schema<number> {

  public validate(_data: unknown, _errors: SchemaErrors): _data is number {
    if (Vts.isNumber(_data) && _data % 2 === 0) {
      return true;
    }

    _errors.push('not even');
    return false;
  }

}

class UpperSchema extends StringSchema {

  public override validate(_data: unknown, _errors: SchemaErrors): _data is string {
    return super.validate(_data, _errors) && _data === _data.toUpperCase();
  }

}

const subclassSchema = Vts.object({n: new EvenSchema(), s: Vts.optional(new UpperSchema())});
const subclassErrors: SchemaErrors = [];
const evenSchema = new EvenSchema();

SchemaCompiler.compile(evenSchema);

expect('subclass valid', SchemaCompiler.validate(subclassSchema, {n: 2, s: 'AB'}, []));
expect('subclass invalid', !SchemaCompiler.validate(subclassSchema, {n: 3, s: 'ab'}, subclassErrors));
expect('subclass errors', JSON.stringify(subclassErrors) === JSON.stringify([{n: ['not even'], s: []}]));
expect('subclass not frozen', !Object.isFrozen(evenSchema));

const arrayElement = Vts.number();
const exactArray = Vts.array(arrayElement);
const indexArray = SchemaCompiler.prepare(Vts.array(arrayElement), {arrays: 'index'});
const arrayWithExtra = Object.assign([1, 2], {extra: 'x'});
const holeyArray = [1, undefined, 3];

delete holeyArray[1];

expect('exact array with extra', !SchemaCompiler.validate(exactArray, arrayWithExtra, []));
expect('index array with extra', SchemaCompiler.validate(indexArray, arrayWithExtra, []));
expect('index array with hole', SchemaCompiler.validate(indexArray, holeyArray, []) === exactArray.validate(holeyArray, []));
expect('prepared mode kept', SchemaCompiler.compile(indexArray).getArrayMode() === 'index');
expect('default mode', SchemaCompiler.compile(exactArray).getArrayMode() === 'exact');
expect('compiled once', SchemaCompiler.compile(exactArray) === SchemaCompiler.compile(exactArray));
expect('other mode throws', run(() => Vts.isObject(SchemaCompiler.compile(indexArray, {arrays: 'exact'}))) === 'throws');

console.info(`Test finished: ${successCnt} of ${successCnt + failCnt} tests were successful and ${failCnt} failed.`);