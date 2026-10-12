<template>
  <div>
    <template v-for="(field, key) in schema" :key="key">
      <div v-if="!field.visible || field.visible(value)" class="my-3">
        <div class="mb-1"
          ><strong>{{ field.label }}</strong
          ><span v-if="field.required"> *</span>
          <Button
            v-if="complex(field) && value[key] == null"
            size="small"
            :disabled="disabled"
            class="ml-2"
            @click="value[key] = defaultFor(field)"
            >配置</Button
          >
          <Button
            v-if="!field.required && value[key] != null"
            size="small"
            :disabled="disabled"
            class="ml-2"
            @click="delete value[key]"
            >移除</Button
          >
        </div>
        <template v-if="value[key] != null || !complex(field)">
          <SchemaFields
            v-if="field.kind === 'object'"
            :value="value[key]"
            :schema="field.fields || {}"
            :disabled="disabled"
            class="border-l pl-4"
          />
          <template v-else-if="field.kind === 'list'">
            <div v-for="(_, index) in value[key]" :key="index" class="border p-3 my-2">
              <SchemaFields
                :value="{ entry: value[key][index] }"
                :schema="{ entry: field.item! }"
                :disabled="disabled"
                @update-entry="value[key][index] = $event"
              />
              <Button size="small" danger :disabled="disabled" @click="value[key].splice(index, 1)">删除此项</Button>
            </div>
            <Button size="small" :disabled="disabled" @click="value[key].push(defaultFor(field.item!))"
              >添加{{ field.label }}</Button
            >
          </template>
          <template v-else-if="field.kind === 'map'">
            <div v-for="(_, name) in value[key]" :key="name" class="border p-3 my-2">
              <div class="flex gap-2"
                ><Input
                  :value="name"
                  :disabled="disabled"
                  @blur="rename(key, String(name), eventValue($event))"
                /><Button danger size="small" :disabled="disabled" @click="delete value[key][name]">删除</Button></div
              >
              <SchemaFields
                :value="{ entry: value[key][name] }"
                :schema="{ entry: field.item! }"
                :disabled="disabled"
                @update-entry="value[key][name] = $event"
              />
            </div>
            <Button size="small" :disabled="disabled" @click="addMap(key, field)">添加{{ field.label }}</Button>
          </template>
          <Select
            v-else-if="field.options || field.optionsFor"
            :value="value[key]"
            :options="(field.optionsFor?.(value) || field.options || []).map((o) => ({ label: o, value: o }))"
            :disabled="disabled"
            style="width: 100%"
            @change="set(key, $event)"
          />
          <Checkbox
            v-else-if="field.kind === 'boolean'"
            :checked="value[key]"
            :disabled="disabled"
            @change="set(key, $event.target.checked)"
            >启用</Checkbox
          >
          <div v-else-if="field.kind === 'scalar' && !field.secretWhen?.(value)" class="flex gap-2">
            <Select
              :value="typeof value[key]"
              :options="[
                { value: 'string', label: '文本' },
                { value: 'number', label: '数字' },
                { value: 'boolean', label: '布尔' },
              ]"
              :disabled="disabled"
              style="width: 120px"
              @change="set(key, $event === 'boolean' ? false : $event === 'number' ? 0 : '')"
            />
            <Checkbox
              v-if="typeof value[key] === 'boolean'"
              :checked="value[key]"
              :disabled="disabled"
              @change="set(key, $event.target.checked)"
              >True</Checkbox
            >
            <InputNumber
              v-else-if="typeof value[key] === 'number'"
              :value="value[key]"
              :disabled="disabled"
              @change="set(key, $event)"
            />
            <Input v-else :value="value[key]" :disabled="disabled" @change="set(key, $event.target.value)" />
          </div>
          <input
            v-else-if="field.kind === 'time'"
            type="time"
            step="1"
            :value="toTime(value[key])"
            :disabled="disabled"
            @change="set(key, fromTime(eventValue($event)))"
          />
          <InputNumber
            v-else-if="field.kind === 'number'"
            :value="value[key]"
            :min="field.min"
            :max="field.max"
            :precision="field.integer ? 0 : undefined"
            :disabled="disabled"
            style="width: 100%"
            @change="set(key, $event)"
          />
          <FunctionEditor
            v-else-if="field.kind === 'function'"
            :value="value[key]"
            :disabled="disabled"
            @update:value="set(key, $event)"
          />
          <SecretTextArea
            v-else-if="field.kind === 'secret' && field.multiline"
            :value="value[key]"
            :disabled="disabled"
            @update:value="set(key, $event)"
          />
          <Input.Password
            v-else-if="field.kind === 'secret' || field.secretWhen?.(value)"
            :value="value[key]"
            :disabled="disabled"
            autocomplete="new-password"
            @change="set(key, $event.target.value)"
          />
          <Input.TextArea
            v-else
            :value="value[key]"
            :disabled="disabled"
            :auto-size="{ minRows: 1, maxRows: 8 }"
            @change="set(key, $event.target.value)"
          />
        </template>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
  import { Button, Checkbox, Input, InputNumber, Select, message } from 'ant-design-vue';
  import { defaultFor, type FieldSchema, type Schema } from '/@/utils/tb/schema';
  import SecretTextArea from './SecretTextArea.vue';
  import FunctionEditor from './FunctionEditor.vue';
  defineOptions({ name: 'SchemaFields' });
  const props = defineProps<{ value: Record<string, any>; schema: Schema; disabled?: boolean }>();
  const emit = defineEmits(['update-entry']);
  const complex = (f: FieldSchema) => ['object', 'list', 'map'].includes(f.kind || '');
  function toTime(ms: number) {
    const seconds = Math.floor((ms || 0) / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
  }
  function eventValue(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  function fromTime(value: string) {
    const [h = 0, m = 0, s = 0] = value.split(':').map(Number);
    return ((h * 60 + m) * 60 + s) * 1000;
  }
  function set(key: string | number, value: any) {
    const previous = props.value[key];
    props.value[key] = value;
    props.schema[key]?.onChange?.(props.value, value, previous);
    if (key === 'entry') emit('update-entry', value);
  }
  function addMap(key: string | number, f: FieldSchema) {
    let i = 1;
    while (`item${i}` in props.value[key]) i++;
    props.value[key][`item${i}`] = defaultFor(f.item!);
  }
  function rename(key: string | number, old: string, next: string) {
    if (old === next) return;
    if (!next.trim() || next in props.value[key] || ['__proto__', 'constructor', 'prototype'].includes(next)) {
      message.warning('键名不能为空或重复');
      return;
    }
    props.value[key][next] = props.value[key][old];
    delete props.value[key][old];
  }
</script>
