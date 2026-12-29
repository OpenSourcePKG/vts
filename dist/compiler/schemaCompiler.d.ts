import { Schema, SchemaErrors } from '../schema.js';
import { ObjectSchemaOptions } from '../schemas/objectSchema.js';
import { CompiledSchema, CompiledSchemaArrayMode } from './compiledSchema.js';
export interface SchemaCompilerOptions {
    arrays?: CompiledSchemaArrayMode;
}
export declare class SchemaCompiler {
    private static readonly _cache;
    private static _mode;
    private static readonly _nodes;
    static compile<Type>(_schema: Schema<Type>, _options?: SchemaCompilerOptions): CompiledSchema<Type>;
    static prepare<S extends Schema<unknown>>(_schema: S, _options?: SchemaCompilerOptions): S;
    static validate<Type>(_schema: Schema<Type>, _data: unknown, _errors: SchemaErrors, _options?: ObjectSchemaOptions): _data is Type;
    private static compileArray;
    private static compileEnum;
    private static compileInstanceof;
    private static compileNode;
    private static compileObject;
    private static compileObject2;
    private static compileOpaque;
    private static compileOr;
    private static compileWrapper;
    private static createNode;
    private static freeze;
}
