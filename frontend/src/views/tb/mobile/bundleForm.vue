<template>
  <SchemaFields :value="value" :schema="schema" :disabled="disabled" />
  <p>Android应用</p
  ><RemoteSelector
    :value="value.androidAppId?.id"
    :source="androidApps"
    :disabled="disabled"
    @update:value="value.androidAppId = $event ? { entityType: 'MOBILE_APP', id: $event } : null"
  />
  <p>iOS应用</p
  ><RemoteSelector
    :value="value.iosAppId?.id"
    :source="iosApps"
    :disabled="disabled"
    @update:value="value.iosAppId = $event ? { entityType: 'MOBILE_APP', id: $event } : null"
  />
  <p>关联OAuth2客户端（清空列表会解除全部关联）</p
  ><RemoteSelector
    v-model:value="value._oauth2ClientIds"
    :source="getOAuthClients"
    :multiple="true"
    :disabled="disabled"
  />
  <div class="flex gap-2 my-3"
    ><Button :disabled="disabled" @click="value.layoutConfig = { pages: defaultMobilePages() }">编辑默认布局</Button>
    <Button :disabled="disabled" @click="value.layoutConfig = null">恢复平台默认布局</Button>
    <Button :disabled="disabled" @click="addPage">添加自定义页</Button></div
  >
  <p v-if="value.layoutConfig == null">使用平台默认布局。</p>
  <div v-for="(page, index) in value.layoutConfig?.pages || []" :key="index" class="border p-3 my-3">
    <div class="flex gap-2"
      ><Button :disabled="disabled || index === 0" @click="move(index, -1)">上移</Button>
      <Button :disabled="disabled || index === value.layoutConfig.pages.length - 1" @click="move(index, 1)"
        >下移</Button
      >
      <Button danger :disabled="disabled" @click="value.layoutConfig.pages.splice(index, 1)">移除</Button></div
    >
    <SchemaFields :value="page" :schema="mobilePageSchema" :disabled="disabled" />
  </div>
</template>
<script setup lang="ts">
  import { Button } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import RemoteSelector from '/@/views/tb/components/RemoteSelector.vue';
  import { mobileApps } from '/@/api/tb/mobile';
  import { getOAuthClients } from '/@/api/tb/oauth2';
  import { defaultMobilePages, mobilePageSchema } from '/@/utils/tb/mobile';
  import type { BasicQuery } from '/@/api/model/baseModel';
  import type { Schema } from '/@/utils/tb/schema';
  const props = defineProps<{ value: any; disabled?: boolean }>();
  const schema: Schema = {
    title: { label: '名称', required: true },
    description: { label: '描述' },
    oauth2Enabled: { label: '启用OAuth2', kind: 'boolean' },
  };
  const androidApps = (q: BasicQuery) => mobileApps(q, 'ANDROID'),
    iosApps = (q: BasicQuery) => mobileApps(q, 'IOS');
  function addPage() {
    props.value.layoutConfig ??= { pages: defaultMobilePages() };
    props.value.layoutConfig.pages.push({ type: 'WEB_VIEW', visible: true, url: '', label: '' });
  }
  function move(index: number, offset: number) {
    const pages = props.value.layoutConfig.pages,
      [page] = pages.splice(index, 1);
    pages.splice(index + offset, 0, page);
  }
</script>
