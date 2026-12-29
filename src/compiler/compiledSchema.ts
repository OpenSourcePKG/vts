import {Schema, SchemaErrors} from '../schema.js';
import {ObjectSchemaOptions} from '../schemas/objectSchema.js';

export type CompiledSchemaArrayMode = 'exact' | 'index';
export type CompiledSchemaCheck = (_data: unknown, _options: ObjectSchemaOptions | undefined) => boolean;

export class CompiledSchema<Type> {

  public constructor(
    private readonly _schema: Schema<Type>,
    private readonly _check: CompiledSchemaCheck,
    private readonly _opaque: boolean,
    private readonly _arrayMode: CompiledSchemaArrayMode
  ) {
  }

  public getArrayMode(): CompiledSchemaArrayMode {
    return this._arrayMode;
  }

  public getSchema(): Schema<Type> {
    return this._schema;
  }

  public check(
    _data: unknown,
    _options?: ObjectSchemaOptions
  ): _data is Type {
    if (this._opaque) {
      return this._schema.validate(_data, [], _options);
    }

    return this._check(_data, _options) || this._schema.validate(_data, [], _options);
  }

  public validate(
    _data: unknown,
    _errors: SchemaErrors,
    _options?: ObjectSchemaOptions
  ): _data is Type {
    if (!this._opaque && this._check(_data, _options)) {
      return true;
    }

    return this._schema.validate(_data, _errors, _options);
  }

}