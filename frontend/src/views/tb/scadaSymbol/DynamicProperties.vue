<template>
  <div v-for="p in definitions" :key="p.id" v-show="visible(p)" class="border-l pl-3 my-3">
    <div
      ><strong>{{ p.name || p.id }}</strong
      ><span v-if="p.required"> *</span><small class="ml-2">{{ p.hint }}</small></div
    >
    <DynamicProperties
      v-if="p.type === 'fieldset'"
      :value="value[p.id] || (value[p.id] = {})"
      :definitions="p.properties || []"
      :conditions="conditions"
      :prefix="path(p) + '.'"
      :disabled="inactive(p)"
    />
    <template v-else-if="p.type === 'array'">
      <div v-for="(_, i) in value[p.id] || []" :key="i" class="border p-2 my-2">
        <DynamicProperties
          :value="{ entry: value[p.id][i] }"
          :definitions="[arrayEntry(p)]"
          :conditions="conditions"
          :prefix="path(p) + '.' + i + '.'"
          :disabled="inactive(p)"
          @entry="value[p.id][i] = $event"
        />
        <Button :disabled="inactive(p)" danger @click="value[p.id].splice(i, 1)">删除</Button> </div
      ><Button :disabled="inactive(p)" @click="add(p)">添加</Button>
    </template>
    <Checkbox
      v-else-if="p.type === 'switch'"
      :checked="value[p.id]"
      :disabled="inactive(p)"
      @change="set(p, $event.target.checked)"
      >启用</Checkbox
    >
    <Select
      v-else-if="p.type === 'select'"
      :value="selection(p)"
      :mode="p.multiple ? 'multiple' : undefined"
      :options="options(p)"
      :allow-clear="p.allowEmptyOption"
      :disabled="inactive(p)"
      style="width: 100%"
      @change="select(p, $event)"
    />
    <Radio.Group
      v-else-if="p.type === 'radios'"
      :value="selection(p)"
      :options="options(p)"
      :disabled="inactive(p)"
      @change="select(p, $event.target.value)"
    />
    <InputNumber
      v-else-if="p.type === 'number'"
      :value="value[p.id]"
      :min="p.min"
      :max="p.max"
      :step="p.step"
      :disabled="inactive(p)"
      @change="set(p, $event)"
    />
    <Input.Password
      v-else-if="p.type === 'password'"
      :value="value[p.id]"
      :disabled="inactive(p)"
      autocomplete="new-password"
      @change="set(p, $event.target.value)"
    />
    <DatePicker
      v-else-if="p.type === 'datetime' && p.dateTimeType !== 'time'"
      :value="value[p.id] == null ? undefined : dayjs(value[p.id])"
      :show-time="p.dateTimeType !== 'date'"
      :allow-clear="p.allowClear"
      :disabled="inactive(p)"
      @change="set(p, $event?.valueOf() ?? null)"
    />
    <TimePicker
      v-else-if="p.type === 'datetime'"
      :value="value[p.id] == null ? undefined : dayjs(value[p.id])"
      :allow-clear="p.allowClear"
      :disabled="inactive(p)"
      @change="set(p, $event?.valueOf() ?? null)"
    />
    <input
      v-else-if="p.type === 'color'"
      type="color"
      :value="value[p.id]"
      :disabled="inactive(p)"
      @input="set(p, eventValue($event))"
    />
    <ObjectEditor
      v-else-if="['font', 'color_settings', 'units'].includes(p.type) && value[p.id] && typeof value[p.id] === 'object'"
      :value="value[p.id]"
      :disabled="inactive(p)"
      @update:value="set(p, $event)"
    />
    <iframe
      v-else-if="p.type === 'htmlSection'"
      :srcdoc="section(p.htmlContent || '')"
      sandbox=""
      title="静态说明"
      class="w-full border-0"
    ></iframe>
    <Input.TextArea
      v-else-if="['textarea', 'javascript', 'json', 'html', 'css', 'markdown'].includes(p.type)"
      :value="typeof value[p.id] === 'object' ? JSON.stringify(value[p.id], null, 2) : value[p.id]"
      :rows="p.rows || 4"
      :disabled="inactive(p)"
      @change="set(p, $event.target.value)"
    />
    <Input v-else :value="value[p.id]" :disabled="inactive(p)" @change="set(p, $event.target.value)" />
    <small v-if="p.subLabel || p.fieldSuffix">{{ p.subLabel }} {{ p.fieldSuffix }}</small>
  </div>
</template>
<script setup lang="ts">
  import { Button, Checkbox, Input, InputNumber, Select, Radio, DatePicker, TimePicker } from 'ant-design-vue';
  import dayjs from 'dayjs';
  import ObjectEditor from '/@/views/tb/components/ObjectEditor.vue';
  import { defaultProperties } from '/@/utils/tb/scada';
  defineOptions({ name: 'DynamicProperties' });
  const props = defineProps<{ value: any; definitions: any[]; conditions: any; prefix?: string; disabled?: boolean }>();
  const emit = defineEmits(['entry']);
  const options = (p: any) => (p.items || []).map((item: any, i: number) => ({ value: String(i), label: item.label }));
  const selection = (p: any) => {
    const index = (value: any) => {
      const i = (p.items || []).findIndex((item: any) => JSON.stringify(item.value) === JSON.stringify(value));
      return i < 0 ? undefined : String(i);
    };
    return p.multiple
      ? (Array.isArray(props.value[p.id]) ? props.value[p.id] : []).map(index).filter((v) => v != null)
      : index(props.value[p.id]);
  };
  function select(p: any, index: any) {
    const resolve = (i: any) => (p.items || [])[Number(i)]?.value;
    set(p, p.multiple ? (index || []).map(resolve) : index == null ? null : resolve(index));
  }
  const path = (p: any) => (props.prefix || '') + p.id;
  const visible = (p: any) => p.visible !== false && props.conditions[path(p)]?.visible !== false;
  const inactive = (p: any) =>
    !!(
      props.disabled ||
      p.disabled ||
      props.conditions[path(p)]?.disabled ||
      (p.disableOnProperty && !props.value[p.disableOnProperty])
    );
  const eventValue = (event: Event) => (event.target as HTMLInputElement).value;
  function set(p: any, value: any) {
    props.value[p.id] = value;
    if (p.id === 'entry') emit('entry', value);
  }
  function add(p: any) {
    if (!Array.isArray(props.value[p.id])) props.value[p.id] = [];
    props.value[p.id].push(defaultProperties([{ ...p, id: 'entry', type: p.arrayItemType }]).entry);
  }
  function arrayEntry(p: any) {
    const entry = { ...p, type: p.arrayItemType, id: 'entry', name: p.arrayItemName || p.name };
    delete entry.condition;
    delete entry.conditionFunction;
    delete entry.disableOnProperty;
    return entry;
  }
  function section(html: string) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const e of Array.from(doc.body.querySelectorAll('*'))) {
      if (['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'LINK', 'META'].includes(e.tagName)) {
        e.remove();
        continue;
      }
      for (const a of Array.from(e.attributes))
        if (/^on/i.test(a.name) || ['href', 'src', 'action'].includes(a.name)) e.removeAttribute(a.name);
    }
    return (
      '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; form-action &apos;none&apos;">' +
      doc.body.innerHTML
    );
  }
</script>
