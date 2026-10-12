// Copyright © 2016-2025 The Thingsboard Authors
// Licensed under the Apache License, Version 2.0.
// https://www.apache.org/licenses/LICENSE-2.0
// Distributed on an AS IS basis, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND.
// 从原生 widget-settings.models.ts 静态投影；仅隔离 iframe 执行。高级实体订阅需仪表盘宿主。
(()=>{
const isDefinedAndNotNull = v => v !== undefined && v !== null;
const isNumber = v => typeof v === 'number';
const isNumeric = v => (v - parseFloat(v) + 1) >= 0;
function parseFunction(source, params) { try {
    return source?.length ? new Function(...params, source) : null;
}
catch {
    return null;
} }
var ColorType;
(function (ColorType) {
    ColorType["constant"] = "constant";
    ColorType["gradient"] = "gradient";
    ColorType["range"] = "range";
    ColorType["function"] = "function";
})(ColorType || (ColorType = {}));
const constantColor = (color) => ({
    type: ColorType.constant,
    color,
    colorFunction: defaultColorFunction
});
const updateGradientMinMaxValues = (colorSettings, minValue, maxValue) => {
    if (isDefinedAndNotNull(colorSettings.gradient)) {
        if (isDefinedAndNotNull(minValue)) {
            colorSettings.gradient.minValue = minValue;
        }
        if (isDefinedAndNotNull(maxValue)) {
            colorSettings.gradient.maxValue = maxValue;
        }
    }
};
const defaultColorFunction = 'var temperature = value;\n' +
    'if (typeof temperature !== undefined) {\n' +
    '  var percent = (temperature + 60)/120 * 100;\n' +
    '  return tinycolor.mix(\'blue\', \'red\', percent).toHexString();\n' +
    '}\n' +
    'return \'blue\';';
class ColorProcessor {
    settings;
    static fromSettings(color, ctx) {
        return ColorProcessor.fromColorProcessorSettings({
            settings: color,
            ctx
        });
    }
    static fromColorProcessorSettings(setting) {
        const settings = setting.settings || constantColor(null);
        switch (settings.type) {
            case ColorType.constant:
                return new ConstantColorProcessor(settings);
            case ColorType.range:
                return new RangeColorProcessor(settings, setting.ctx);
            case ColorType.function:
                return new FunctionColorProcessor(settings);
            case ColorType.gradient:
                updateGradientMinMaxValues(settings, setting.minGradientValue, setting.maxGradientValue);
                return new GradientColorProcessor(settings, setting.ctx);
            default:
                return new ConstantColorProcessor(settings);
        }
    }
    color;
    colorUpdated;
    constructor(settings) {
        this.settings = settings;
        this.color = settings.color;
    }
    destroy() { }
    ;
}
class ConstantColorProcessor extends ColorProcessor {
    settings;
    constructor(settings) {
        super(settings);
        this.settings = settings;
    }
    update(value) { }
}
class FunctionColorProcessor extends ColorProcessor {
    settings;
    colorFunction;
    constructor(settings) {
        super(settings);
        this.settings = settings;
        this.colorFunction = parseFunction(settings.colorFunction, ['value']);
    }
    update(value) {
        if (this.colorFunction) {
            this.color = this.colorFunction(value) || this.settings.color;
        }
    }
}
class AdvancedModeColorProcessor extends ColorProcessor {
    constructor(settings, ctx) { super(settings); this.advancedMode = this.getCurrentConfig()?.advancedMode; if (this.advancedMode && this.datasourceConfigs().some(v => v?.type && v.type !== 'constant'))
        throw new Error('颜色实时实体订阅需要完整仪表盘宿主'); }
    update(value) { }
    destroy() { }
}
class RangeColorProcessor extends AdvancedModeColorProcessor {
    settings;
    ctx;
    constructor(settings, ctx) {
        super(settings, ctx);
        this.settings = settings;
        this.ctx = ctx;
    }
    update(value) {
        super.update(value);
        this.color = this.computeFromRange(value);
    }
    updatedAdvancedData(data) {
        for (const keyData of data) {
            if (keyData && keyData.data && keyData.data[0]) {
                const attrValue = keyData.data[0][1];
                if (isFinite(attrValue)) {
                    for (const currentIndex of keyData.dataKey.settings.indexes) {
                        const index = Math.floor(currentIndex / 2);
                        if (index === currentIndex / 2) {
                            this.settings.rangeList.rangeAdvanced[index].from.value = attrValue;
                        }
                        else {
                            this.settings.rangeList.rangeAdvanced[index].to.value = attrValue;
                        }
                    }
                }
            }
        }
    }
    datasourceConfigs() {
        const configs = [];
        for (const range of this.settings.rangeList.rangeAdvanced) {
            if (range.from) {
                configs.push(range.from);
            }
            if (range.to) {
                configs.push(range.to);
            }
        }
        return configs;
    }
    getCurrentConfig() {
        return this.settings.rangeList;
    }
    computeFromRange(value) {
        let rangeList = this.settings.rangeList;
        let advancedMode = false;
        if (isDefinedAndNotNull(this.settings.rangeList?.advancedMode)) {
            advancedMode = this.settings.rangeList.advancedMode;
            rangeList = advancedMode ?
                this.settings.rangeList.rangeAdvanced :
                this.settings.rangeList.range;
        }
        if (rangeList?.length && isDefinedAndNotNull(value) && isNumeric(value)) {
            const num = Number(value);
            for (const range of rangeList) {
                if (advancedMode ?
                    (RangeColorProcessor.constantAdvancedRange(range) && range.from.value === num) :
                    (RangeColorProcessor.constantRange(range) && range.from === num)) {
                    return range.color;
                }
                else if (advancedMode ?
                    ((!isNumber(range.from.value) || num >= range.from.value) && (!isNumber(range.to.value) || num < range.to.value)) :
                    ((!isNumber(range.from) || num >= range.from) && (!isNumber(range.to) || num < range.to))) {
                    return range.color;
                }
            }
        }
        return this.settings.color;
    }
    static constantRange(range) {
        return isNumber(range.from) && isNumber(range.to) && range.from === range.to;
    }
    static constantAdvancedRange(range) {
        return isNumber(range.from.value) && isNumber(range.to.value) && range.from.value === range.to.value;
    }
}
class GradientColorProcessor extends AdvancedModeColorProcessor {
    settings;
    ctx;
    minValue;
    maxValue;
    constructor(settings, ctx) {
        super(settings, ctx);
        this.settings = settings;
        this.ctx = ctx;
        this.minValue = isDefinedAndNotNull(settings.gradient.minValue) ? settings.gradient.minValue : 0;
        this.maxValue = isDefinedAndNotNull(settings.gradient.maxValue) ? settings.gradient.maxValue : 100;
    }
    update(value) {
        const progress = this.calculateProgress(+value, this.minValue, this.maxValue);
        super.update(progress);
        this.color = this.getGradientColor(progress, this.advancedMode ? this.settings.gradient.gradientAdvanced : this.settings.gradient.gradient);
    }
    updatedAdvancedData(data) {
        for (const keyData of data) {
            if (keyData && keyData.data && keyData.data[0]) {
                const attrValue = keyData.data[0][1];
                if (isFinite(attrValue)) {
                    for (const index of keyData.dataKey.settings.indexes) {
                        this.settings.gradient.gradientAdvanced[index].source.value = attrValue;
                    }
                }
            }
        }
    }
    datasourceConfigs() {
        const configs = [];
        for (const gradient of this.settings.gradient.gradientAdvanced) {
            configs.push(gradient.source);
        }
        return configs;
    }
    getCurrentConfig() {
        return this.settings.gradient;
    }
    calculateProgress(current, min, max) {
        if (current < min) {
            return 0;
        }
        else if (current > max) {
            return 1;
        }
        return (current - min) / (max - min);
    }
    getGradientColor(progress, levelColors) {
        const colorsCount = levelColors.length;
        const inc = colorsCount > 1 ? (1 / (colorsCount - 1)) : 1;
        const colorsRange = [];
        levelColors.forEach((levelColor, i) => {
            const color = typeof levelColor === 'string' ? levelColor : levelColor.color;
            if (color !== null) {
                const tColor = tinycolor(color);
                colorsRange.push({
                    pct: typeof levelColor !== 'string' ?
                        this.calculateProgress(+levelColor.source.value, this.minValue, this.maxValue) : inc * i,
                    color: tColor.toRgb(),
                    alpha: tColor.getAlpha(),
                    rgbString: tColor.toRgbString()
                });
            }
        });
        if (progress === 0 || colorsRange.length === 1) {
            return colorsRange[0].rgbString;
        }
        for (let j = 1; j < colorsRange.length; j++) {
            if (progress <= colorsRange[j].pct) {
                const lower = colorsRange[j - 1];
                const upper = colorsRange[j];
                const range = upper.pct - lower.pct;
                const rangePct = (progress - lower.pct) / range;
                const pctLower = 1 - rangePct;
                const pctUpper = rangePct;
                const color = tinycolor({
                    r: Math.floor(lower.color.r * pctLower + upper.color.r * pctUpper),
                    g: Math.floor(lower.color.g * pctLower + upper.color.g * pctUpper),
                    b: Math.floor(lower.color.b * pctLower + upper.color.b * pctUpper),
                    a: (lower.alpha + upper.alpha) / 2
                });
                return color.toRgbString();
            }
        }
        return colorsRange[colorsRange.length - 1].rgbString;
    }
}
window.SCADAColor = ColorProcessor;

})();
