import {CompiledSchemaArrayMode} from '../src/compiler/compiledSchema.js';
import {SchemaCompiler} from '../src/compiler/schemaCompiler.js';
import {Schema} from '../src/schema.js';
import {Vts} from '../src/vts.js';

const createSchemas = (): Record<string, Schema<unknown>> => ({
  enumOr: Vts.object({
    list: Vts.array(Vts.object({
      kind: Vts.enum({a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f'}),
      value: Vts.or([Vts.string(), Vts.number(), Vts.null()])
    }))
  }),
  list: Vts.object({
    list: Vts.array(Vts.object({
      active: Vts.boolean(),
      email: Vts.string(),
      id: Vts.number(),
      name: Vts.string(),
      tags: Vts.array(Vts.string())
    })),
    statusCode: Vts.string()
  }),
  object: Vts.object({
    active: Vts.boolean(),
    address: Vts.object({
      city: Vts.string(),
      street: Vts.string(),
      zip: Vts.string()
    }),
    age: Vts.number(),
    email: Vts.string(),
    items: Vts.array(Vts.object({
      price: Vts.number(),
      qty: Vts.number(),
      sku: Vts.string()
    })),
    name: Vts.string(),
    tags: Vts.array(Vts.string())
  })
});

const objectData = {
  active: true,
  address: {
    city: 'Berlin',
    street: 'Street 1',
    zip: '12345'
  },
  age: 33,
  email: 'jane@example.org',
  items: Array.from({length: 5}, (_v, _i) => ({price: 1.5, qty: _i, sku: `sku${_i}`})),
  name: 'Jane',
  tags: ['a', 'b', 'c']
};

const listData = {
  list: Array.from({length: 100}, (_v, _i) => ({
    active: _i % 2 === 0,
    email: `user${_i}@example.org`,
    id: _i,
    name: `Item ${_i}`,
    tags: ['a', 'b', 'c']
  })),
  statusCode: 'ok'
};

const enumOrData = {
  list: Array.from({length: 50}, (_v, _i) => ({kind: 'abcdef'[_i % 6], value: [null, 'value', _i][_i % 3]}))
};

const cases: [string, string, unknown, number][] = [
  ['object (valid)', 'object', objectData, 200000],
  ['list of 100 objects (valid)', 'list', listData, 10000],
  ['list of 50 with enum and or (valid)', 'enumOr', enumOrData, 10000],
  ['object (invalid)', 'object', {...objectData, age: 'x'}, 200000]
];

const measure = (_fn: () => void, _runs: number): number => {
  for (let i = 0; i < _runs / 10; i += 1) {
    _fn();
  }

  const start = performance.now();

  for (let i = 0; i < _runs; i += 1) {
    _fn();
  }

  return (performance.now() - start) * 1000 / _runs;
};

const schemas = createSchemas();

for (const arrays of ['exact', 'index'] as CompiledSchemaArrayMode[]) {
  const compiledSchemas = createSchemas();

  console.info(`arrays: ${arrays}`);

  for (const [name, key, data, runs] of cases) {
    const compiled = SchemaCompiler.compile(compiledSchemas[key], {arrays});
    let validateTime = Infinity;
    let compiledTime = Infinity;

    for (let round = 0; round < 3; round += 1) {
      validateTime = Math.min(validateTime, measure(() => schemas[key].validate(data, []), runs));
      compiledTime = Math.min(compiledTime, measure(() => compiled.validate(data, []), runs));
    }

    console.info(`  ${name.padEnd(36)} validate ${validateTime.toFixed(2).padStart(7)} µs, compiled ${compiledTime.toFixed(2).padStart(7)} µs, ${(validateTime / compiledTime).toFixed(1)}x`);
  }
}