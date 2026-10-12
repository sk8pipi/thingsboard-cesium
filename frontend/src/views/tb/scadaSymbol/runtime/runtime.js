// 此文件只作为源码字符串注入sandbox=allow-scripts的独立iframe，主页面不执行。
(() => {
  const { SVG } = window.SVG;
  const { CssScadaSymbolAnimations, ScadaSymbolFlowConnectorAnimations, generateElementId } = window.SCADAAnimations;
  const { channel, generation } = window.SCADA_BOOT;
  let context, metadata, render, css, connectors, propertyModel;
  const colorProcessors=[];
  function renderProperties(definitions,model) {
    const result={...model};
    const convert=(p,value)=>p.type==='color_settings'?color(value):p.type==='fieldset'?renderProperties(p.properties||[],value||{}):value;
    function color(value){const processor=window.SCADAColor.fromSettings(value||{type:'constant',color:'#000'});colorProcessors.push(processor);return processor;}
    for(const p of definitions) result[p.id]=p.type==='array'?(model[p.id]||[]).map(v=>convert({...p,type:p.arrayItemType},v)):convert(p,model[p.id]);
    return result;
  }
  function updateProperties(model){colorProcessors.splice(0).forEach(p=>p.destroy());propertyModel=model;return renderProperties(metadata.properties,model);}
  const observers = new Map();
  const iconCallbacks = new Map(), iconCache = new Map();
  const send = (type, extra = {}) => parent.postMessage({channel, generation, type, ...extra}, '*');
  const list = e => Array.isArray(e) ? e : [e];
  function setIcon(elements,name,size=12,color='#0000008A',center=true) {
    for(const element of list(elements)) {
      if(element.type!=='g')continue;
      if(element.remember('iconData')===JSON.stringify({name,size,color,center}))continue;
      const requestId=generateElementId();element.remember('iconRequestId',requestId);
      const apply=source=>{if(element.remember('iconRequestId')!==requestId)return;element.clear();let icon;if(source){icon=SVG(source);icon.size(size,size).fill(color);icon.node.style.color=color;element.add(icon);}else icon=element.text(name.split(':').pop()).font({family:'Material Icons',size}).fill(color);if(center){const box=icon.bbox();icon.translate(-box.cx,-box.cy);}element.remember('iconData',JSON.stringify({name,size,color,center}));};
      if(name.startsWith('mdi:')||['google-logo','github-logo','facebook-logo','apple-logo','queues-list','trendz','trendz-settings','windows','macos','linux','docker'].includes(name)) {
        if(iconCache.has(name))apply(iconCache.get(name));else{iconCallbacks.set(requestId,{name,apply});send('icon',{name,requestId});}
      } else apply();
    }
  }
  const compile = (body, args) => {
    if (!body) return () => {};
    if (typeof body === 'object' && Object.keys(body.modules || {}).length) throw new Error('资源模块需独立审核');
    return new Function(...args, typeof body === 'string' ? body : body.body);
  };
  const converter = window.SCADAUnits.getUnitConverter({instant: value => value});
  async function convertFunction(body,args,sources) {
    if(typeof body==='string'||!Object.keys(body?.modules||{}).length)return compile(body,args);
    const aliases=Object.keys(body.modules);
    const modules=await Promise.all(aliases.map(async alias=>{if(typeof sources?.[alias]!=='string')throw new Error('缺少模块');const url=URL.createObjectURL(new Blob([sources[alias]],{type:'text/javascript'}));try{return await import(url);}finally{URL.revokeObjectURL(url);}}));
    const fn=new Function(...args,...aliases,body.body);
    return (...values)=>fn(...values,...modules);
  }
  let unitSystem = 'METRIC';
  function symbol(unit) { return unit && typeof unit === 'object' ? unit[unitSystem] || unit.from : unit; }
  const convertUnit = (value, unit) => {
    if (unit && typeof unit === 'object') { try { return converter.convert(Number(value), unit.from, symbol(unit)); } catch { throw new Error('单位转换无效'); } }
    return value;
  };
  function run() {
    try {
      render(context, context.svg);
      for (const tag of metadata.tags) for (const element of context.tags[tag.tag] || []) compile(tag.stateRenderFunction, ['ctx','element'])(context, element);
      const conditions = {};
      function collect(definitions,model,prefix='') {
        for(const p of definitions) {
          conditions[prefix+p.id] = {visible:!p.condition||!!compile(p.condition,['property','model'])(p,model),disabled:!!(p.disabled||(p.disableOnProperty&&!model[p.disableOnProperty]))};
          if(p.type==='fieldset')collect(p.properties||[],model[p.id]||{},prefix+p.id+'.');
          if(p.type==='array'&&p.arrayItemType==='fieldset')for(const [i,value] of (model[p.id]||[]).entries()){const entry={...p,type:'fieldset',id:'entry'};delete entry.condition;delete entry.conditionFunction;delete entry.disableOnProperty;collect([entry],{entry:value},prefix+p.id+'.'+i+'.');}
        }
      }
      collect(metadata.properties,propertyModel);
      send('conditions',{conditions});
    } catch { send('error',{message:'符号渲染或条件函数执行失败，请检查函数及API用法'}); }
  }
  function initialize(data) {
    metadata = data.metadata; unitSystem = data.unitSystem || 'METRIC';
    const documentSvg = new DOMParser().parseFromString(data.svg,'image/svg+xml').documentElement;
    document.getElementById('shape').replaceChildren(document.importNode(documentSvg,true));
    const svg = SVG(document.getElementById('shape').firstElementChild);
    svg.size('100%','100%');
    css = new CssScadaSymbolAnimations(svg,{raf: cb => { const id = requestAnimationFrame(cb); return () => cancelAnimationFrame(id); }});
    connectors = new ScadaSymbolFlowConnectorAnimations();
    const tags = {};
    for (const node of svg.node.querySelectorAll('*')) { const tag = node.getAttributeNS('https://thingsboard.io/svg','tag') || node.getAttribute('tb:tag'); if (tag) (tags[tag] ||= []).push(SVG(node)); }
    context = {svg,tags,values:data.values,properties:updateProperties(data.properties),api:{
      generateElementId,
      unitSymbol:symbol,convertUnitValue:convertUnit,
      formatValue:(value, settingsOrDec, units, showZeroDecimals) => {
        const settings = typeof settingsOrDec === 'object' ? settingsOrDec : {decimals:settingsOrDec,units,showZeroDecimals};
        const converted = convertUnit(value, settings?.units);
        let formatted = Number.isFinite(Number(converted)) && settings?.decimals != null ? Number(converted).toFixed(Math.max(0,Math.min(20,Number(settings.decimals)))) : String(converted ?? '');
        if (settings?.showZeroDecimals === false && formatted.includes('.')) formatted = formatted.replace(/\.?(0+)$/,'');
        return formatted + (settings?.ignoreUnitSymbol ? '' : (symbol(settings?.units) || ''));
      },
      text:(elements,text) => list(elements).forEach(e => { if (e.type==='text') (e.children()[0]?.type==='tspan' ? e.children()[0] : e).text(String(text)); else if (e.type==='tspan') e.text(String(text)); }),
      font:(elements,font,color) => list(elements).forEach(e => { if (e.type==='text') { if(font) e.font({...font,size:font.size!=null&&font.sizeUnit?font.size+font.sizeUnit:null}); if(color)e.fill(color); } }),
      icon:setIcon,
      cssAnimate:(e,duration)=>css.animate(e,duration),cssAnimation:e=>css.animation(e),resetCssAnimation:e=>css.resetAnimation(e),finishCssAnimation:e=>css.finishAnimation(e),
      connectorAnimate:(e,path,reverse)=>connectors.animate(e,path,reverse),connectorAnimation:e=>connectors.animation(e),resetConnectorAnimation:e=>connectors.resetAnimation(e),finishConnectorAnimation:e=>connectors.finishAnimation(e),
      disable:elements=>list(elements).forEach(e=>e.attr({'pointer-events':'none'})),enable:elements=>list(elements).forEach(e=>e.attr({'pointer-events':null})),
      setValue:(id,value)=>{if(metadata.behavior.some(b=>b.type==='value'&&b.id===id)&&context.values[id]!==value){context.values[id]=value;requestAnimationFrame(run);}},
      callAction:(_event,behaviorId,value,observer)=>{if(!metadata.behavior.some(b=>b.id===behaviorId&&['action','widgetAction'].includes(b.type)))return;const requestId=generateElementId();observers.set(requestId,observer || {});setTimeout(()=>{const o=observers.get(requestId);if(o){observers.delete(requestId);o.error?.(new Error('动作等待超时'));}},120000);send('action',{behaviorId,value,requestId});},
    }};
    render = compile(metadata.stateRenderFunction,['ctx','svg']);
    for (const tag of metadata.tags) for (const element of tags[tag.tag] || []) for (const [trigger,action] of Object.entries(tag.actions || {})) {
      if (trigger!=='click') continue;
      element.on(trigger,event=>{try{compile(action.actionFunction,['ctx','element','event'])(context,element,event);}catch{send('error',{message:'标签动作函数执行失败'});}});
    }
    run();send('ready');
  }
  addEventListener('message', async event => {
    const data=event.data;
    if(event.source!==parent || !data || data.channel!==channel || data.generation!==generation)return;
    try {
      if(data.type==='init')initialize(data);
      else if(data.type==='values'&&context){Object.assign(context.values,data.values);context.properties=updateProperties(data.properties);run();}
      else if(data.type==='actionResult'){const o=observers.get(data.requestId);observers.delete(data.requestId);if(data.success){o?.next?.();o?.complete?.();}else{o?.error?.(new Error('动作失败或取消'));}}
      else if(data.type==='iconResult'){const pending=iconCallbacks.get(data.requestId);if(pending){iconCallbacks.delete(data.requestId);iconCache.set(pending.name,data.svg);pending.apply(data.svg);}}
      else if(data.type==='convert'){
        const setting=data.setting || {};let value=data.value;
        if(data.direction==='read'){
          if(setting.type==='FUNCTION'){let input=value;try{if(typeof value==='string')input=JSON.parse(value);}catch{}value=await (await convertFunction(setting.dataToValueFunction,['data'],data.modules))(input);}
          if(data.valueType==='BOOLEAN')value=value===setting.compareToValue;
        }else if(setting.type==='CONSTANT')value=setting.constantValue;
        else if(setting.type==='FUNCTION')value=await (await convertFunction(setting.valueToDataFunction,['value'],data.modules))(value);
        else if(setting.type==='NONE')value=null;
        send('converted',{requestId:data.requestId,value});
      }
    }catch{if(data.type==='convert')send('converted',{requestId:data.requestId,error:true});else send('error',{message:'沙箱初始化或函数执行失败'});}
  });
  send('ready',{bootstrap:true});
})();
