import { Schema } from '../schema.js';
import { ArraySchema } from '../schemas/arraySchema.js';
import { BooleanSchema } from '../schemas/booleanSchema.js';
import { DateSchema } from '../schemas/dateSchema.js';
import { EnumSchema } from '../schemas/enumSchema.js';
import { EqualSchema } from '../schemas/equalSchema.js';
import { ErrorSchema } from '../schemas/errorSchema.js';
import { InstanceofSchema } from '../schemas/instanceofSchema.js';
import { NullSchema } from '../schemas/nullSchema.js';
import { NumberSchema } from '../schemas/numberSchema.js';
import { Object2Schema } from '../schemas/object2Schema.js';
import { ObjectSchema } from '../schemas/objectSchema.js';
import { DiscriminatorSchema } from '../schemas/objectSchema/discriminatorSchema.js';
import { OptionalSchema } from '../schemas/objectSchema/optionalSchema.js';
import { OrSchema } from '../schemas/orSchema.js';
import { RegExpSchema } from '../schemas/regExpSchema.js';
import { StringSchema } from '../schemas/stringSchema.js';
import { UndefinedSchema } from '../schemas/undefinedSchema.js';
import { UnknownSchema } from '../schemas/unknownSchema.js';
import { Vts } from '../vts.js';
import { CompiledSchema } from './compiledSchema.js';
export class SchemaCompiler {
    static compile(_schema, _options) {
        const cached = this._cache.get(_schema);
        if (cached) {
            if (!Vts.isUndefined(_options?.arrays) && _options.arrays !== cached.getArrayMode()) {
                throw new Error(`schema already compiled with arrays mode ${cached.getArrayMode()}`);
            }
            return cached;
        }
        const previousMode = this._mode;
        this._mode = _options?.arrays ?? 'exact';
        try {
            const node = this.compileNode(_schema);
            const compiled = new CompiledSchema(_schema, node.check, node.opaque, this._mode);
            this._cache.set(_schema, compiled);
            return compiled;
        }
        finally {
            this._mode = previousMode;
        }
    }
    static prepare(_schema, _options) {
        this.compile(_schema, _options);
        return _schema;
    }
    static validate(_schema, _data, _errors, _options) {
        return this.compile(_schema).validate(_data, _errors, _options);
    }
    static compileArray(_schema, _internals) {
        if (!Vts.isInstanceOf(_internals._elementsSchema, Schema)) {
            return this.compileOpaque(_schema);
        }
        const elementCheck = this.compileNode(_internals._elementsSchema).check;
        if (this._mode === 'index') {
            return this.freeze(_schema, (_data, _options) => {
                if (!Vts.isArray(_data)) {
                    return false;
                }
                for (const element of _data) {
                    if (!elementCheck(element, _options)) {
                        return false;
                    }
                }
                return true;
            });
        }
        return this.freeze(_schema, (_data, _options) => {
            if (!Vts.isArray(_data)) {
                return false;
            }
            for (const key in _data) {
                if (!elementCheck(_data[key], _options)) {
                    return false;
                }
            }
            return true;
        });
    }
    static compileEnum(_schema, _internals) {
        const values = _internals._enum;
        if (!Vts.isObject(values, false)) {
            return this.compileOpaque(_schema);
        }
        return this.freeze(_schema, (_data) => {
            for (const key in values) {
                if (values[key] === _data && Object.prototype.hasOwnProperty.call(values, key)) {
                    return true;
                }
            }
            return false;
        });
    }
    static compileInstanceof(_schema, _internals) {
        const constructor = _internals._constructor;
        if (!Vts.isFunction(constructor)) {
            return this.compileOpaque(_schema);
        }
        return this.freeze(_schema, (_data) => _data instanceof constructor);
    }
    static compileNode(_schema) {
        const nodes = this._nodes[this._mode];
        let node = nodes.get(_schema);
        if (!node) {
            node = this.createNode(_schema);
            nodes.set(_schema, node);
        }
        return node;
    }
    static compileObject(_schema, _internals) {
        const schemaItems = _internals._schemaItems;
        if (!Vts.isObject(schemaItems, false)) {
            return this.compileOpaque(_schema);
        }
        const items = [];
        for (const [key, schema] of Object.entries(schemaItems)) {
            if (!Vts.isInstanceOf(schema, Schema)) {
                return this.compileOpaque(_schema);
            }
            items.push({
                check: this.compileNode(schema).check,
                key,
                required: !Vts.isInstanceOf(schema, OptionalSchema)
            });
        }
        Object.freeze(schemaItems);
        return this.freeze(_schema, (_data, _options) => {
            const ownOptions = _internals._options?.objectSchema;
            const strict = _options?.objectSchema?.strict ?? ownOptions?.strict ?? true;
            const ignoreAdditionalItems = _options?.objectSchema?.ignoreAdditionalItems ??
                ownOptions?.ignoreAdditionalItems ?? false;
            if (!Vts.isObject(_data, strict)) {
                return false;
            }
            for (const item of items) {
                if (item.key in _data) {
                    if (!item.check(_data[item.key], _options)) {
                        return false;
                    }
                }
                else if (item.required) {
                    return false;
                }
            }
            if (!ignoreAdditionalItems) {
                for (const dataKey in _data) {
                    if (!(dataKey in schemaItems)) {
                        return false;
                    }
                }
            }
            return true;
        });
    }
    static compileObject2(_schema, _internals) {
        if (!Vts.isInstanceOf(_internals._keySchema, Schema) || !Vts.isInstanceOf(_internals._valuesSchema, Schema)) {
            return this.compileOpaque(_schema);
        }
        const keyCheck = this.compileNode(_internals._keySchema).check;
        const valueCheck = this.compileNode(_internals._valuesSchema).check;
        return this.freeze(_schema, (_data) => {
            if (!Vts.isObject(_data)) {
                return false;
            }
            for (const key in _data) {
                if (!keyCheck(key, undefined) || !valueCheck(_data[key], undefined)) {
                    return false;
                }
            }
            return true;
        });
    }
    static compileOpaque(_schema) {
        return {
            check: (_data, _options) => _schema.validate(_data, [], _options),
            opaque: true
        };
    }
    static compileOr(_schema, _internals) {
        const types = _internals._types;
        if (!Vts.isArray(types)) {
            return this.compileOpaque(_schema);
        }
        const checks = [];
        for (const [index, type] of types.entries()) {
            if (!(index in types) || !Vts.isInstanceOf(type, Schema)) {
                return this.compileOpaque(_schema);
            }
            checks.push(this.compileNode(type).check);
        }
        Object.freeze(types);
        return this.freeze(_schema, (_data, _options) => {
            for (const check of checks) {
                if (check(_data, _options)) {
                    return true;
                }
            }
            return false;
        });
    }
    static compileWrapper(_schema, _internals, _optional) {
        if (!Vts.isInstanceOf(_internals._schema, Schema)) {
            return this.compileOpaque(_schema);
        }
        const node = this.compileNode(_internals._schema);
        const innerCheck = node.check;
        Object.freeze(_schema);
        return {
            check: _optional ? (_data, _options) => Vts.isUndefined(_data) || innerCheck(_data, _options) : innerCheck,
            opaque: node.opaque
        };
    }
    static createNode(_schema) {
        const internals = _schema;
        switch (Object.getPrototypeOf(_schema)) {
            case ArraySchema.prototype:
                return this.compileArray(_schema, internals);
            case BooleanSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isBoolean(_data));
            case DateSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isDate(_data));
            case DiscriminatorSchema.prototype:
                return this.compileWrapper(_schema, internals, false);
            case EnumSchema.prototype:
                return this.compileEnum(_schema, internals);
            case EqualSchema.prototype:
                return this.freeze(_schema, (_data) => _data === internals._value);
            case ErrorSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isError(_data));
            case InstanceofSchema.prototype:
                return this.compileInstanceof(_schema, internals);
            case NullSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isNull(_data));
            case NumberSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isNumber(_data));
            case Object2Schema.prototype:
                return this.compileObject2(_schema, internals);
            case ObjectSchema.prototype:
                return this.compileObject(_schema, internals);
            case OptionalSchema.prototype:
                return this.compileWrapper(_schema, internals, true);
            case OrSchema.prototype:
                return this.compileOr(_schema, internals);
            case RegExpSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isRegExp(_data));
            case StringSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isString(_data) &&
                    (!internals._options?.test || internals._options.test(_data)));
            case UndefinedSchema.prototype:
                return this.freeze(_schema, (_data) => Vts.isUndefined(_data));
            case UnknownSchema.prototype:
                return this.freeze(_schema, () => true);
            default:
                return this.compileOpaque(_schema);
        }
    }
    static freeze(_schema, _check) {
        Object.freeze(_schema);
        return {
            check: _check,
            opaque: false
        };
    }
}
SchemaCompiler._cache = new WeakMap();
SchemaCompiler._mode = 'exact';
SchemaCompiler._nodes = {
    exact: new WeakMap(),
    index: new WeakMap()
};
