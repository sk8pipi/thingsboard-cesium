// Copyright ThingsBoard Authors 2016-2025 / Apache-2.0，原生动画框架独立投影。
(() => {
///
/// Copyright © 2016-2025 The Thingsboard Authors
///
/// Licensed under the Apache License, Version 2.0 (the "License");
/// you may not use this file except in compliance with the License.
/// You may obtain a copy of the License at
///
///     http://www.apache.org/licenses/LICENSE-2.0
///
/// Unless required by applicable law or agreed to in writing, software
/// distributed under the License is distributed on an "AS IS" BASIS,
/// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
/// See the License for the specific language governing permissions and
/// limitations under the License.
///

// 本地原生动画的框架独立投影，仅在隔离iframe运行。
const { SVG, Matrix, Timeline } = window.SVG;
const syncTime = Date.now();
const generateElementId = () => 's' + Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
const deepClone = (x) => JSON.parse(JSON.stringify(x));
const isDefinedAndNotNull = (x) => x !== undefined && x !== null;
const isUndefined = (x) => x === undefined;
const isNumeric = (x) => Number.isFinite(Number(x));
const isSafari = () => /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
const isFirefox = () => /Firefox/.test(navigator.userAgent);
const scadaSymbolAnimationId = 'scadaSymbolAnimation';
const scadaSymbolConnectorFlowAnimationId = 'scadaSymbolConnectorFlowAnimation';
class CssScadaSymbolAnimations {
    constructor(svgShape, raf) {
        this.svgShape = svgShape;
        this.raf = raf;
    }
    animate(element, duration = 1000) {
        this.checkOldAnimation(element);
        return this.setupAnimation(element, this.createAnimation(element, duration));
    }
    animation(element) {
        return element.remember(scadaSymbolAnimationId);
    }
    resetAnimation(element) {
        const animation = element.remember(scadaSymbolAnimationId);
        if (animation) {
            animation.stop();
            element.remember(scadaSymbolAnimationId, null);
        }
    }
    finishAnimation(element) {
        const animation = element.remember(scadaSymbolAnimationId);
        if (animation) {
            animation.finish();
            element.remember(scadaSymbolAnimationId, null);
        }
    }
    checkOldAnimation(element) {
        const previousAnimation = element.remember(scadaSymbolAnimationId);
        if (previousAnimation) {
            previousAnimation.finish();
        }
    }
    setupAnimation(element, animation) {
        element.remember(scadaSymbolAnimationId, animation);
        return animation;
    }
    createAnimation(element, duration) {
        const fallbackToJs = (isSafari() || isFirefox()) && element.type === 'pattern';
        if (fallbackToJs) {
            return new JsScadaSymbolAnimation(element, duration);
        }
        else {
            return new CssScadaSymbolAnimation(this.svgShape, this.raf, element, duration);
        }
    }
}
class ScadaSymbolFlowConnectorAnimations {
    constructor() { }
    animate(element, path = '', reversedPath = '') {
        this.checkOldAnimation(element);
        return this.setupAnimation(element, this.createAnimation(element, path, reversedPath));
    }
    animation(element) {
        return element.remember(scadaSymbolConnectorFlowAnimationId);
    }
    resetAnimation(element) {
        const animation = element.remember(scadaSymbolConnectorFlowAnimationId);
        if (animation) {
            animation.stop();
            element.remember(scadaSymbolConnectorFlowAnimationId, null);
        }
    }
    finishAnimation(element) {
        const animation = element.remember(scadaSymbolConnectorFlowAnimationId);
        if (animation) {
            animation.finish();
            element.remember(scadaSymbolConnectorFlowAnimationId, null);
        }
    }
    setupAnimation(element, animation) {
        element.remember(scadaSymbolConnectorFlowAnimationId, animation);
        return animation;
    }
    checkOldAnimation(element) {
        const previousAnimation = element.remember(scadaSymbolConnectorFlowAnimationId);
        if (previousAnimation) {
            previousAnimation.finish();
        }
    }
    createAnimation(element, path, reversedPath) {
        return new FlowConnectorAnimation(element, path, reversedPath);
    }
}
class FlowConnectorAnimation {
    constructor(element, path, pathReversed) {
        this.element = element;
        this._duration = 1;
        this._lineColor = '#C8DFF7';
        this._lineWidth = 4;
        this._strokeLineCap = 'butt';
        this._dashWidth = 10;
        this._dashGap = 10;
        this._direction = true;
        this._path = path;
        this._reversedPath = pathReversed;
        const dashArray = `${this._dashWidth} ${this._dashGap}`;
        const values = `${this._dashWidth + this._dashGap};0`;
        this._animation = SVG(`<path d="${this._path}" stroke-dasharray="${dashArray}" stroke-linecap="${this._strokeLineCap}" fill="none" stroke="${this._lineColor}" stroke-width="${this._lineWidth}">` +
            `<animate attributeName="stroke-dashoffset" values="${values}" dur="${this._duration}s" begin="indefinite" calcMode="linear" repeatCount="indefinite"></animate></path>`);
    }
    play() {
        if (!this.element.node.childElementCount) {
            this.element.add(this._animation);
        }
        const animateElement = this.element.node.getElementsByTagName('animate')[0];
        const offset = ((Date.now() - syncTime) % 1000) * -1;
        animateElement.beginElementAt(offset);
    }
    stop() {
        const animateElement = this.element.node.getElementsByTagName('animate')[0];
        animateElement?.endElement();
    }
    finish() {
        this.element.findOne('path')?.remove();
    }
    flowAppearance(width, color, linecap, dashWidth, dashGap) {
        const totalLength = this._animation.node.getTotalLength();
        let offset = 0;
        if ((totalLength % 100) !== 0) {
            const clientWidth = totalLength < 100 ? 100 : this.element.node.ownerSVGElement.clientWidth;
            const clientWidthDash = clientWidth / (dashWidth + dashGap);
            const totalLengthDash = totalLength / clientWidthDash;
            offset = ((dashWidth + dashGap) - totalLengthDash) / 2;
        }
        this._lineColor = color;
        this._lineWidth = width;
        this._strokeLineCap = linecap;
        this._dashWidth = dashWidth - offset;
        this._dashGap = dashGap - offset;
        const dashArray = `${this._dashWidth} ${this._dashGap}`;
        const values = `${this._dashWidth + (this._dashGap || this._dashWidth)};0`;
        this._animation.stroke({ width, color, linecap, dasharray: dashArray });
        this._animation.findOne('animate').attr('values', values);
        return this;
    }
    duration(speed) {
        this._duration = speed;
        this._animation.findOne('animate').attr('dur', `${speed}s`);
        return this;
    }
    direction(direction) {
        this._direction = direction;
        this._animation.attr('d', direction ? this._path : this._reversedPath);
        return this;
    }
}
class CssScadaSymbolAnimation {
    constructor(svgShape, raf, element, duration = 1000) {
        this.svgShape = svgShape;
        this.raf = raf;
        this.element = element;
        this._active = false;
        this._running = true;
        this._speed = 1;
        this._duration = 1000;
        this._easing = 'linear';
        this._times = 1;
        this._swing = false;
        this._hasAnimations = false;
        this._transformOriginX = null;
        this._transformOriginY = null;
        this._caf = null;
        this._duration = duration;
        this.fixPatternAnimationForChrome();
    }
    fixPatternAnimationForChrome() {
        try {
            const userAgent = window.navigator.userAgent;
            if (+(/Chrome\/(\d+)/i.exec(userAgent)[1]) > 0) {
                if (this.svgShape.defs().findOne('pattern') && !this.svgShape.defs().findOne('pattern.empty-animation')) {
                    this.svgShape.defs().add(SVG('<pattern class="empty-animation"></pattern>'));
                    this.svgShape.style()
                        .rule('.' + 'empty-animation', { 'animation-name': 'empty-animation', 'animation-duration': '1000ms', 'animation-iteration-count': 'infinite' })
                        .addText('@keyframes empty-animation {0% {<!--opacity:1;-->}100% {<!--opacity:1;-->}}');
                }
            }
        }
        catch (e) { }
    }
    running() {
        return this._active && this._running;
    }
    play() {
        if (!this._running) {
            this._running = true;
            this.updateAnimationStyle('animation-play-state', this.playStateStyle());
        }
    }
    pause() {
        if (this._running) {
            this._running = false;
            this.updateAnimationStyle('animation-play-state', this.playStateStyle());
        }
    }
    stop() {
        this._running = false;
        if (this._hasAnimations) {
            this.destroy();
            this.applyStartAttrs();
        }
    }
    finish() {
        this._running = false;
        if (this._hasAnimations) {
            this.destroy();
        }
    }
    speed(speed) {
        this._speed = speed;
        this.updateAnimationStyle('animation-duration', this.durationStyle());
        this.updateAnimationStyle('animation-play-state', this.playStateStyle());
        return this;
    }
    ease(easing) {
        this._easing = this.easingLiteralToCssEasing(easing);
        this.updateAnimationStyle('animation-timing-function', this._easing);
        return this;
    }
    loop(times = 0, swing = false) {
        this._times = times;
        this._swing = swing;
        if (this._animationStyle) {
            this.createOrUpdateAnimation();
        }
        return this;
    }
    transform(transform, relative = false) {
        this._hasAnimations = true;
        for (const key of Object.keys(transform)) {
            const val = transform[key];
            if (!isFinite(val) && !Array.isArray(val)) {
                delete transform[key];
            }
        }
        if (this._transform) {
            this._transform = Object.assign(this._transform, transform);
        }
        else {
            this._transform = deepClone(transform);
        }
        this._relative = relative;
        this.createOrUpdateAnimation();
        return this;
    }
    rotate(r, cx, cy) {
        return this.transform({ rotate: r, ox: cx, oy: cy }, true);
    }
    x(x) {
        return this.transform({ translateX: x });
    }
    y(y) {
        return this.transform({ translateY: y });
    }
    size(width, height) {
        const box = this.element.bbox();
        if (width == null || height == null) {
            if (width == null) {
                width = box.width / box.height * height;
            }
            else if (height == null) {
                height = box.height / box.width * width;
            }
        }
        const scaleX = width / box.width;
        const scaleY = height / box.height;
        return this.scale(scaleX, scaleY);
    }
    width(width) {
        return this.size(width, this.element.bbox().height);
    }
    height(height) {
        return this.size(this.element.bbox().width, height);
    }
    move(x, y) {
        const box = this.element.bbox();
        const dx = x - box.x;
        const dy = y - box.y;
        return this.dmove(dx, dy);
    }
    dmove(dx, dy) {
        return this.transform({ translateX: dx, translateY: dy }, true);
    }
    relative(x, y) {
        return this.transform({ translateX: x, translateY: y }, true);
    }
    scale(x, y, cx, cy) {
        return this.transform({ scaleX: x, scaleY: isUndefined(y) ? x : y, ox: cx, oy: cy }, true);
    }
    attr(attr, value) {
        this._hasAnimations = true;
        if (!this._attrs) {
            this._attrs = {};
        }
        if (typeof attr === 'object') {
            for (const key of Object.keys(attr)) {
                this._attrs[key] = attr[key];
            }
        }
        else {
            this._attrs[attr] = value;
        }
        this.createOrUpdateAnimation();
        return this;
    }
    createOrUpdateAnimation() {
        this.destroy();
        this._caf = this.raf.raf(() => this.prepareAnimation());
    }
    prepareAnimation() {
        this._active = true;
        this.prepareTransform();
        this.prepareStartEndAttrs();
        this._animationName = 'animation_' + generateElementId();
        this.element.on('animationend', (evt) => {
            if (evt.animationName === this._animationName) {
                this.destroy();
            }
        });
        this._animationStyle = this.svgShape.style();
        const styles = {
            'animation-name': this._animationName,
            'animation-duration': this.durationStyle(),
            'animation-timing-function': this._easing,
            'animation-iteration-count': this._times === 0 ? 'infinite' : this._times,
            'animation-play-state': this.playStateStyle()
        };
        this._animationStyle.rule('.' + this._animationName, styles);
        const keyframes = this.animationKeyframes();
        let keyframesCss = `\n@keyframes ${this._animationName} {\n`;
        for (const keyframe of keyframes) {
            let keyframeCss = `  ${keyframe.stop} {\n`;
            for (const i of Object.keys(keyframe.style)) {
                keyframeCss += '    ' + i + ':' + keyframe.style[i] + ';\n';
            }
            keyframeCss += '  }\n';
            keyframesCss += keyframeCss;
        }
        keyframesCss += '}';
        this._animationStyle.addText(keyframesCss);
        setTimeout(() => {
            this.element.addClass(this._animationName);
            if (!this._swing) {
                this.applyEndAttrs();
            }
        }, 0);
    }
    destroy() {
        this.element.off('animationend');
        this._active = false;
        if (this._caf) {
            this._caf();
            this._caf = null;
        }
        if (this._animationStyle) {
            this._animationStyle.remove();
            this.element.removeClass(this._animationName);
            this._animationStyle = null;
            this._animationName = null;
        }
    }
    updateAnimationStyle(attrName, value) {
        if (this._animationStyle) {
            const styleText = this._animationStyle.node.innerHTML;
            const attrValueRegex = new RegExp(`${attrName}:([^;]+);`);
            this._animationStyle.node.innerHTML = styleText.replace(attrValueRegex, `${attrName}:${value};`);
        }
    }
    durationStyle() {
        return (this._speed > 0 && this._duration > 0) ? Math.round((this._duration / this._speed) * (this._swing ? 2 : 1)) + 'ms' : '1000ms';
    }
    playStateStyle() {
        return (this._running && this._speed > 0) ? 'running' : 'paused';
    }
    animationKeyframes() {
        const keyframes = [];
        let startStyle = {};
        let endStyle = {};
        if (this._transform) {
            const transformed = this.transformedData();
            startStyle = this.cssTransform();
            endStyle = this.cssTransform(transformed);
        }
        if (this._attrs) {
            startStyle = { ...startStyle, ...this.currentCssAttrs() };
            endStyle = { ...endStyle, ...this.toCssAttrs(this._attrs) };
        }
        keyframes.push({
            stop: '0%',
            style: startStyle
        });
        if (this._swing) {
            keyframes.push(...[
                {
                    stop: '50%',
                    style: endStyle
                },
                {
                    stop: '100%',
                    style: startStyle
                }
            ]);
        }
        else {
            keyframes.push({
                stop: '100%',
                style: endStyle
            });
        }
        return keyframes;
    }
    prepareStartEndAttrs() {
        if (this._attrs) {
            this._startAttrs = { ...this._startAttrs, ...this.currentSvgAttrs() };
            this._endAttrs = { ...this._endAttrs, ...this._attrs };
        }
    }
    applyStartAttrs() {
        if (this._initialTransform) {
            this.element.transform(this._initialTransform);
        }
        if (this._startAttrs) {
            this.element.attr(this._startAttrs);
        }
    }
    applyEndAttrs() {
        if (this._transform) {
            this.element.transform(this._transform, this._relative);
        }
        if (this._endAttrs) {
            this.element.attr(this._endAttrs);
        }
    }
    prepareTransform() {
        if (this._transform) {
            this._transformOriginX = this.element.cx();
            this._transformOriginY = this.element.cy();
            if (isDefinedAndNotNull(this._transform.originX)) {
                this._transformOriginX = this._transform.originX;
            }
            else if (isDefinedAndNotNull(this._transform.ox)) {
                this._transformOriginX = this._transform.ox;
            }
            if (isDefinedAndNotNull(this._transform.originY)) {
                this._transformOriginY = this._transform.originY;
            }
            else if (isDefinedAndNotNull(this._transform.oy)) {
                this._transformOriginX = this._transform.oy;
            }
            this._transformOriginX = this.normFloat(this._transformOriginX);
            this._transformOriginY = this.normFloat(this._transformOriginY);
            const transformValue = this.element.attr('transform');
            const hasMatrixTransform = transformValue && transformValue.startsWith('matrix');
            if (hasMatrixTransform) {
                const matrix = new Matrix(this.element);
                this._initialTransform = matrix.decompose(this._transformOriginX, this._transformOriginY);
            }
            else {
                this._initialTransform = this.element.transform();
            }
            this._initialTransform.originX = this._transformOriginX;
            this._initialTransform.originY = this._transformOriginY;
            for (const key of ['translateX', 'translateY', 'scaleX', 'scaleY', 'rotate']) {
                this._initialTransform[key] = this.normFloat(this._initialTransform[key]);
            }
            for (const key of ['b', 'c']) {
                this._initialTransform[key] = this.normFloat(this._initialTransform[key], 0);
            }
        }
    }
    transformedData() {
        const transformed = {};
        const transform = this._initialTransform;
        for (const key of Object.keys(this._transform)) {
            if (this._relative) {
                if (['scaleX', 'scaleY'].includes(key)) {
                    transformed[key] = this.normFloat(transform[key] * this._transform[key]);
                }
                else {
                    transformed[key] = this.normFloat(transform[key] + this._transform[key]);
                }
            }
            else {
                transformed[key] = this.normFloat(this._transform[key]);
            }
        }
        return transformed;
    }
    currentCssAttrs() {
        const cssAttrs = {};
        const computed = getComputedStyle(this.element.node);
        for (const key of Object.keys(this._attrs)) {
            const value = computed.getPropertyValue(key);
            if (isDefinedAndNotNull(value)) {
                cssAttrs[key] = value;
            }
        }
        return cssAttrs;
    }
    currentSvgAttrs() {
        const svgAttrs = {};
        for (const key of Object.keys(this._attrs)) {
            const value = this.element.attr(key);
            if (isDefinedAndNotNull(value)) {
                svgAttrs[key] = value;
            }
        }
        return svgAttrs;
    }
    toCssAttrs(attrs) {
        const cssAttrs = {};
        for (const key of Object.keys(attrs)) {
            let val = attrs[key];
            if (['x', 'y', 'width', 'height'].includes(key)) {
                if (isNumeric(val)) {
                    val += 'px';
                }
            }
            cssAttrs[key] = val;
        }
        return cssAttrs;
    }
    cssTransform(inputTransform) {
        let transform = this._initialTransform || this.element.transform();
        if (inputTransform) {
            transform = deepClone(transform);
            Object.assign(transform, inputTransform);
        }
        return {
            'transform-origin': `${transform.originX}px ${transform.originY}px`,
            transform: `translate(${transform.translateX}px, ${transform.translateY}px) ` +
                `scale(${transform.scaleX}, ${transform.scaleY}) ` +
                `rotate(${transform.rotate}deg)`
        };
    }
    normFloat(num, digits = 2) {
        const factor = Math.pow(10, digits);
        return Math.round((num + Number.EPSILON) * factor) / factor;
    }
    easingLiteralToCssEasing(easing) {
        switch (easing) {
            case '<>':
                return 'ease-in-out';
            case '-':
                return 'linear';
            case '>':
                return 'ease-out';
            case '<':
                return 'ease-in';
            default:
                return easing;
        }
    }
}
class JsScadaSymbolAnimation {
    constructor(element, duration = 1000) {
        this.element = element;
        this._running = true;
        this._timeline = this.element.timeline();
        this._runner = this.element.animate(duration, 0, 'now').ease('-');
    }
    runner() {
        return this._runner;
    }
    running() {
        return this._running;
    }
    play() {
        if (!this._running) {
            this._timeline.play();
            this._running = true;
        }
    }
    pause() {
        if (this._running) {
            this._timeline.pause();
            this._running = false;
        }
    }
    stop() {
        this._running = false;
        this._timeline.stop();
        this._timeline = new Timeline();
        this.element.timeline(this._timeline);
    }
    finish() {
        this._running = false;
        this._timeline.finish();
        this._timeline = new Timeline();
        this.element.timeline(this._timeline);
    }
    speed(speed) {
        this._timeline.speed(speed);
        return this;
    }
    // Runner methods
    ease(easing) {
        this._runner.ease(easing);
        return this;
    }
    loop(times, swing, wait) {
        if (typeof times === 'object') {
            this._runner.loop(times);
        }
        else {
            this._runner.loop(times, swing, wait);
        }
        return this;
    }
    transform(transform, relative) {
        this._runner.transform(transform, relative);
        return this;
    }
    rotate(_r, _cx, _cy) {
        this._runner.rotate(...arguments);
        return this;
    }
    x(x) {
        this._runner.x(x);
        return this;
    }
    y(y) {
        this._runner.y(y);
        return this;
    }
    size(width, height) {
        this._runner.size(width, height);
        return this;
    }
    width(width) {
        this._runner.width(width);
        return this;
    }
    height(height) {
        this._runner.height(height);
        return this;
    }
    move(x, y) {
        this._runner.move(x, y);
        return this;
    }
    dmove(dx, dy) {
        this._runner.dmove(dx, dy);
        return this;
    }
    relative(_x, _y) {
        this._runner.relative(...arguments);
        return this;
    }
    scale(_x, _y, _cx, _cy) {
        this._runner.scale(...arguments);
        return this;
    }
    attr(a, v) {
        this._runner.attr(a, v);
        return this;
    }
}

window.SCADAAnimations={CssScadaSymbolAnimations,ScadaSymbolFlowConnectorAnimations,generateElementId};
})();
