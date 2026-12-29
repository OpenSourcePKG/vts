import { Schema, SchemaErrors } from '../schema.js';
import { ObjectSchemaOptions } from '../schemas/objectSchema.js';
export type CompiledSchemaArrayMode = 'exact' | 'index';
export type CompiledSchemaCheck = (_data: unknown, _options: ObjectSchemaOptions | undefined) => boolean;
export declare class CompiledSchema<Type> {
    private readonly _schema;
    private readonly _check;
    private readonly _opaque;
    private readonly _arrayMode;
    constructor(_schema: Schema<Type>, _check: CompiledSchemaCheck, _opaque: boolean, _arrayMode: CompiledSchemaArrayMode);
    getArrayMode(): CompiledSchemaArrayMode;
    getSchema(): Schema<Type>;
    check(_data: unknown, _options?: ObjectSchemaOptions): _data is Type;
    validate(_data: unknown, _errors: SchemaErrors, _options?: ObjectSchemaOptions): _data is Type;
}
