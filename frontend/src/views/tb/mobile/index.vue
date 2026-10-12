<template>
  <Tabs :destroy-inactive-tab-pane="true" class="p-4">
    <Tabs.TabPane key="apps" tab="移动应用">
      <ManagementTable
        title="移动应用"
        :columns="appColumns"
        :list="mobileApps"
        :get="getMobileApp"
        :persist="saveMobileApp"
        :destroy="deleteMobileApp"
        :create="createApp"
        :schema="mobileAppSchema"
        :validate="validateMobileApp"
      >
        <template #form="{ value, busy }"
          ><p>平台：{{ value.platformType }}</p
          ><SchemaFields :value="value" :schema="mobileAppSchema(value)" :disabled="busy"
        /></template>
      </ManagementTable>
    </Tabs.TabPane>
    <Tabs.TabPane key="bundles" tab="应用包与布局">
      <ManagementTable
        title="应用包"
        :columns="bundleColumns"
        :list="mobileBundles"
        :get="getMobileBundle"
        :persist="saveMobileBundle"
        :destroy="deleteMobileBundle"
        :create="createBundle"
        :schema="bundleSchema"
        :validate="validateBundle"
      >
        <template #form="{ value, busy }"><BundleForm :value="value" :disabled="busy" /></template>
        <template #actions="{ record }"
          ><Popconfirm title="下载应用配置？文件含应用密钥，请妥善保管。" @confirm="download(record.id.id)"
            ><Button size="small" :disabled="downloading">配置文件</Button></Popconfirm
          ></template
        >
      </ManagementTable>
      <Alert v-if="error" :message="error" type="error" />
    </Tabs.TabPane>
    <Tabs.TabPane key="qr" tab="二维码设置"><QrSettings /></Tabs.TabPane>
  </Tabs>
</template>
<script setup lang="ts">
  import { ref, onBeforeUnmount } from 'vue';
  import { Tabs, Button, Popconfirm, Alert } from 'ant-design-vue';
  import ManagementTable from '/@/views/tb/components/ManagementTable.vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import {
    mobileApps,
    getMobileApp,
    saveMobileApp,
    deleteMobileApp,
    mobileBundles,
    getMobileBundle,
    saveMobileBundle,
    deleteMobileBundle,
  } from '/@/api/tb/mobile';
  import { mobileAppSchema, validateMobileApp, mobileConfiguration, validateMobilePage } from '/@/utils/tb/mobile';
  import type { Schema } from '/@/utils/tb/schema';
  import BundleForm from './bundleForm.vue';
  import QrSettings from './qrSettings.vue';
  const appColumns = [
      { title: '包名', dataIndex: 'pkgName' },
      { title: '名称', dataIndex: 'title' },
      { title: '平台', dataIndex: 'platformType' },
      { title: '状态', dataIndex: 'status' },
      { title: '操作', key: 'actions' },
    ],
    bundleColumns = [
      { title: '名称', dataIndex: 'title' },
      { title: 'Android', dataIndex: 'androidPkgName' },
      { title: 'iOS', dataIndex: 'iosPkgName' },
      { title: '操作', key: 'actions' },
    ];
  function createApp() {
    return {
      pkgName: '',
      title: '',
      platformType: 'ANDROID',
      status: 'DRAFT',
      appSecret: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(64)))),
      versionInfo: {},
      storeInfo: {},
    };
  }
  const createBundle = () => ({
    title: '',
    description: '',
    oauth2Enabled: false,
    layoutConfig: null,
    _oauth2ClientIds: [],
  });
  const bundleSchema: Schema = { title: { label: '名称', required: true } };
  function validateBundle(v: any) {
    if (!v.androidAppId?.id && !v.iosAppId?.id) throw new Error('至少选择一个移动应用');
    if (v.title.length > 255) throw new Error('名称最多255字符');
    for (const p of v.layoutConfig?.pages || []) validateMobilePage(p);
    const ids = (v.layoutConfig?.pages || []).filter((p) => p.type === 'DEFAULT').map((p) => p.id);
    if (new Set(ids).size !== ids.length) throw new Error('默认页面不能重复');
  }
  const downloading = ref(false),
    error = ref('');
  let alive = true;
  async function download(id: string) {
    if (downloading.value) return;
    downloading.value = true;
    error.value = '';
    try {
      const bundle = await getMobileBundle(id),
        [android, ios] = await Promise.all([
          bundle.androidAppId?.id ? getMobileApp(bundle.androidAppId.id) : Promise.resolve(undefined),
          bundle.iosAppId?.id ? getMobileApp(bundle.iosAppId.id) : Promise.resolve(undefined),
        ]);
      if (!alive) return;
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(mobileConfiguration(bundle, android, ios, location.origin), null, 2)], {
          type: 'application/json',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'configs.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      if (alive) error.value = '应用配置下载失败';
    } finally {
      if (alive) downloading.value = false;
    }
  }
  onBeforeUnmount(() => {
    alive = false;
  });
</script>
