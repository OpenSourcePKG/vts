export class CompiledSchema {
    constructor(_schema, _check, _opaque, _arrayMode) {
        this._schema = _schema;
        this._check = _check;
        this._opaque = _opaque;
        this._arrayMode = _arrayMode;
    }
    getArrayMode() {
        return this._arrayMode;
    }
    getSchema() {
        return this._schema;
    }
    check(_data, _options) {
        if (this._opaque) {
            return this._schema.validate(_data, [], _options);
        }
        return this._check(_data, _options) || this._schema.validate(_data, [], _options);
    }
    validate(_data, _errors, _options) {
        if (!this._opaque && this._check(_data, _options)) {
            return true;
        }
        return this._schema.validate(_data, _errors, _options);
    }
}
