// 从仓库原生网关扩展静态提取；Apache-2.0 / ThingsBoard Authors 2016-2025。
export const gatewayDefaults = {
  socket: {
    '3.6': {
      socket: {
        type: 'TCP',
        address: '127.0.0.1',
        port: 50000,
        bufferSize: 1024,
      },
      devices: [
        {
          address: '*:*',
          deviceName: 'Device Example',
          deviceType: 'default',
          encoding: 'utf-8',
          telemetry: [
            {
              key: 'temp',
              byteFrom: 0,
              byteTo: -1,
            },
            {
              key: 'hum',
              byteFrom: 0,
              byteTo: 2,
            },
          ],
          attributes: [
            {
              key: 'name',
              byteFrom: 0,
              byteTo: -1,
            },
            {
              key: 'num',
              byteFrom: 2,
              byteTo: 4,
            },
          ],
          attributeRequests: [
            {
              type: 'shared',
              requestExpressionSource: 'constant',
              attributeNameExpressionSource: 'constant',
              requestExpression: '${[0:3]==atr}',
              attributeNameExpression: '[3:]',
            },
          ],
          attributeUpdates: [
            {
              encoding: 'utf-16',
              attributeOnThingsBoard: 'sharedName',
            },
          ],
          serverSideRpc: [
            {
              methodRPC: 'rpcMethod1',
              withResponse: true,
              encoding: 'utf-8',
            },
          ],
        },
      ],
    },
    legacy: {
      type: 'TCP',
      address: '127.0.0.1',
      port: 50000,
      bufferSize: 1024,
      devices: [
        {
          address: '*:*',
          deviceName: 'Device Example',
          deviceType: 'default',
          encoding: 'utf-8',
          telemetry: [
            {
              key: 'temp',
              byteFrom: 0,
              byteTo: -1,
            },
            {
              key: 'hum',
              byteFrom: 0,
              byteTo: 2,
            },
          ],
          attributes: [
            {
              key: 'name',
              byteFrom: 0,
              byteTo: -1,
            },
            {
              key: 'num',
              byteFrom: 2,
              byteTo: 4,
            },
          ],
          attributeRequests: [
            {
              type: 'shared',
              requestExpression: '${[0:3]==atr}',
              attributeNameExpression: '[3:]',
            },
          ],
          attributeUpdates: [
            {
              encoding: 'utf-16',
              attributeOnThingsBoard: 'sharedName',
            },
          ],
          serverSideRpc: [
            {
              methodRPC: 'rpcMethod1',
              withResponse: true,
              methodProcessing: 'write',
              encoding: 'utf-8',
            },
          ],
        },
      ],
    },
  },
  mqtt: {
    '3.5.2': {
      broker: {
        host: '127.0.0.1',
        port: 1883,
        clientId: 'ThingsBoard_gateway',
        version: 5,
        maxMessageNumberPerWorker: 10,
        maxNumberOfWorkers: 100,
        sendDataOnlyOnChange: false,
        security: {
          type: 'anonymous',
        },
      },
      mapping: [
        {
          topicFilter: 'sensor/data',
          subscriptionQos: 1,
          converter: {
            type: 'json',
            deviceInfo: {
              deviceNameExpressionSource: 'message',
              deviceNameExpression: '${serialNumber}',
              deviceProfileExpressionSource: 'message',
              deviceProfileExpression: '${sensorType}',
            },
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
              {
                type: 'string',
                key: '${sensorModel}',
                value: 'on',
              },
            ],
            timeseries: [
              {
                type: 'string',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
              {
                type: 'string',
                key: 'combine',
                value: '${hum}:${temp}',
              },
            ],
          },
        },
        {
          topicFilter: 'sensor/+/data',
          subscriptionQos: 1,
          converter: {
            type: 'json',
            deviceInfo: {
              deviceNameExpressionSource: 'topic',
              deviceNameExpression: '(?<=sensor/)(.*?)(?=/data)',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'Thermometer',
            },
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'string',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          topicFilter: 'sensor/raw_data',
          subscriptionQos: 1,
          converter: {
            type: 'bytes',
            deviceInfo: {
              deviceNameExpressionSource: 'message',
              deviceNameExpression: '[0:4]',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'default',
            },
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'raw',
                key: 'rawData',
                value: '[:]',
              },
            ],
            timeseries: [
              {
                type: 'raw',
                key: 'temp',
                value: '[4:]',
              },
            ],
          },
        },
        {
          topicFilter: 'custom/sensors/+',
          subscriptionQos: 1,
          converter: {
            type: 'custom',
            extension: 'CustomMqttUplinkConverter',
            cached: true,
            extensionConfig: {
              temperature: 2,
              humidity: 2,
              batteryLevel: 1,
            },
          },
        },
      ],
      requestsMapping: {
        connectRequests: [
          {
            topicFilter: 'sensor/connect',
            deviceInfo: {
              deviceNameExpressionSource: 'message',
              deviceNameExpression: '${serialNumber}',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'Thermometer',
            },
          },
          {
            topicFilter: 'sensor/+/connect',
            deviceInfo: {
              deviceNameExpressionSource: 'topic',
              deviceNameExpression: '(?<=sensor/)(.*?)(?=/connect)',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'Thermometer',
            },
          },
        ],
        disconnectRequests: [
          {
            topicFilter: 'sensor/disconnect',
            deviceInfo: {
              deviceNameExpressionSource: 'message',
              deviceNameExpression: '${serialNumber}',
            },
          },
          {
            topicFilter: 'sensor/+/disconnect',
            deviceInfo: {
              deviceNameExpressionSource: 'topic',
              deviceNameExpression: '(?<=sensor/)(.*?)(?=/connect)',
            },
          },
        ],
        attributeRequests: [
          {
            retain: false,
            topicFilter: 'v1/devices/me/attributes/request',
            deviceInfo: {
              deviceNameExpressionSource: 'message',
              deviceNameExpression: '${serialNumber}',
            },
            attributeNameExpressionSource: 'message',
            attributeNameExpression: '${versionAttribute}, ${pduAttribute}',
            topicExpression: 'devices/${deviceName}/attrs',
            valueExpression: '${attributeKey}: ${attributeValue}',
          },
        ],
        attributeUpdates: [
          {
            retain: true,
            deviceNameFilter: '.*',
            attributeFilter: 'firmwareVersion',
            topicExpression: 'sensor/${deviceName}/${attributeKey}',
            valueExpression: '{"${attributeKey}":"${attributeValue}"}',
          },
        ],
        serverSideRpc: [
          {
            type: 'twoWay',
            deviceNameFilter: '.*',
            methodFilter: 'echo',
            requestTopicExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
            responseTopicExpression: 'sensor/${deviceName}/response/${methodName}/${requestId}',
            responseTopicQoS: 1,
            responseTimeout: 10000,
            valueExpression: '${params}',
          },
          {
            type: 'oneWay',
            deviceNameFilter: '.*',
            methodFilter: 'no-reply',
            requestTopicExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
            valueExpression: '${params}',
          },
        ],
      },
    },
    legacy: {
      broker: {
        name: 'Default Local Broker',
        host: '127.0.0.1',
        port: 1883,
        clientId: 'ThingsBoard_gateway',
        version: 5,
        maxMessageNumberPerWorker: 10,
        maxNumberOfWorkers: 100,
        sendDataOnlyOnChange: false,
        security: {
          type: 'basic',
          username: 'user',
          password: 'password',
        },
      },
      mapping: [
        {
          topicFilter: 'sensor/data',
          converter: {
            type: 'json',
            deviceNameJsonExpression: '${serialNumber}',
            deviceTypeJsonExpression: '${sensorType}',
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
              {
                type: 'string',
                key: '${sensorModel}',
                value: 'on',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
              {
                type: 'string',
                key: 'combine',
                value: '${hum}:${temp}',
              },
            ],
          },
        },
        {
          topicFilter: 'sensor/+/data',
          converter: {
            type: 'json',
            deviceNameTopicExpression: '(?<=sensor/)(.*?)(?=/data)',
            deviceTypeTopicExpression: 'Thermometer',
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          topicFilter: 'sensor/raw_data',
          converter: {
            type: 'bytes',
            deviceNameExpression: '[0:4]',
            deviceTypeExpression: 'default',
            sendDataOnlyOnChange: false,
            timeout: 60000,
            attributes: [
              {
                type: 'raw',
                key: 'rawData',
                value: '[:]',
              },
            ],
            timeseries: [
              {
                type: 'raw',
                key: 'temp',
                value: '[4:]',
              },
            ],
          },
        },
        {
          topicFilter: 'custom/sensors/+',
          converter: {
            type: 'custom',
            extension: 'CustomMqttUplinkConverter',
            cached: true,
            'extension-config': {
              temperatureBytes: 2,
              humidityBytes: 2,
              batteryLevelBytes: 1,
            },
          },
        },
      ],
      connectRequests: [
        {
          topicFilter: 'sensor/connect',
          deviceNameJsonExpression: '${serialNumber}',
        },
        {
          topicFilter: 'sensor/+/connect',
          deviceNameTopicExpression: '(?<=sensor/)(.*?)(?=/connect)',
        },
      ],
      disconnectRequests: [
        {
          topicFilter: 'sensor/disconnect',
          deviceNameJsonExpression: '${serialNumber}',
        },
        {
          topicFilter: 'sensor/+/disconnect',
          deviceNameTopicExpression: '(?<=sensor/)(.*?)(?=/disconnect)',
        },
      ],
      attributeRequests: [
        {
          retain: false,
          topicFilter: 'v1/devices/me/attributes/request',
          deviceNameJsonExpression: '${serialNumber}',
          attributeNameJsonExpression: '${versionAttribute}, ${pduAttribute}',
          topicExpression: 'devices/${deviceName}/attrs',
          valueExpression: '${attributeKey}: ${attributeValue}',
        },
      ],
      attributeUpdates: [
        {
          retain: true,
          deviceNameFilter: '.*',
          attributeFilter: 'firmwareVersion',
          topicExpression: 'sensor/${deviceName}/${attributeKey}',
          valueExpression: '{"${attributeKey}":"${attributeValue}"}',
        },
      ],
      serverSideRpc: [
        {
          deviceNameFilter: '.*',
          methodFilter: 'echo',
          requestTopicExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
          responseTopicExpression: 'sensor/${deviceName}/response/${methodName}/${requestId}',
          responseTimeout: 10000,
          valueExpression: '${params}',
        },
        {
          deviceNameFilter: '.*',
          methodFilter: 'no-reply',
          requestTopicExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
          valueExpression: '${params}',
        },
      ],
    },
  },
  modbus: {
    '3.5.2': {
      master: {
        slaves: [
          {
            host: '127.0.0.1',
            port: 5021,
            type: 'tcp',
            method: 'socket',
            timeout: 35,
            byteOrder: 'LITTLE',
            wordOrder: 'LITTLE',
            retries: true,
            retryOnEmpty: true,
            retryOnInvalid: true,
            pollPeriod: 5000,
            unitId: 1,
            deviceName: 'Temp Sensor',
            deviceType: 'default',
            connectAttemptTimeMs: 5000,
            connectAttemptCount: 5,
            waitAfterFailedAttemptsMs: 300000,
            reportStrategy: {
              type: 'ON_REPORT_PERIOD',
              reportPeriod: 30000,
            },
            attributes: [
              {
                tag: 'string_read',
                type: 'string',
                functionCode: 4,
                objectsCount: 4,
                address: 1,
                reportStrategy: {
                  type: 'ON_REPORT_PERIOD',
                  reportPeriod: 15000,
                },
              },
              {
                tag: 'bits_read',
                type: 'bits',
                functionCode: 4,
                objectsCount: 1,
                address: 5,
              },
              {
                tag: '8int_read',
                type: '8int',
                functionCode: 4,
                objectsCount: 1,
                address: 6,
              },
              {
                tag: '16int_read',
                type: '16int',
                functionCode: 4,
                objectsCount: 1,
                address: 7,
              },
              {
                tag: '32int_read_divider',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 8,
                divider: 10,
              },
              {
                tag: '8int_read_multiplier',
                type: '8int',
                functionCode: 4,
                objectsCount: 1,
                address: 10,
                multiplier: 10,
              },
              {
                tag: '32int_read',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 11,
              },
              {
                tag: '64int_read',
                type: '64int',
                functionCode: 4,
                objectsCount: 4,
                address: 13,
              },
            ],
            timeseries: [
              {
                tag: '8uint_read',
                type: '8uint',
                functionCode: 4,
                objectsCount: 1,
                address: 17,
                reportStrategy: {
                  type: 'ON_REPORT_PERIOD',
                  reportPeriod: 15000,
                },
              },
              {
                tag: '16uint_read',
                type: '16uint',
                functionCode: 4,
                objectsCount: 2,
                address: 18,
              },
              {
                tag: '32uint_read',
                type: '32uint',
                functionCode: 4,
                objectsCount: 4,
                address: 20,
              },
              {
                tag: '64uint_read',
                type: '64uint',
                functionCode: 4,
                objectsCount: 1,
                address: 24,
              },
              {
                tag: '16float_read',
                type: '16float',
                functionCode: 4,
                objectsCount: 1,
                address: 25,
              },
              {
                tag: '32float_read',
                type: '32float',
                functionCode: 4,
                objectsCount: 2,
                address: 26,
              },
              {
                tag: '64float_read',
                type: '64float',
                functionCode: 4,
                objectsCount: 4,
                address: 28,
              },
            ],
            attributeUpdates: [
              {
                tag: 'shared_attribute_write',
                type: '32int',
                functionCode: 6,
                objectsCount: 2,
                address: 29,
              },
            ],
            rpc: [
              {
                tag: 'setValue',
                type: 'bits',
                functionCode: 5,
                objectsCount: 1,
                address: 31,
              },
              {
                tag: 'getValue',
                type: 'bits',
                functionCode: 1,
                objectsCount: 1,
                address: 31,
              },
              {
                tag: 'setCPUFanSpeed',
                type: '32int',
                functionCode: 16,
                objectsCount: 2,
                address: 33,
              },
              {
                tag: 'getCPULoad',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 35,
              },
            ],
          },
        ],
      },
      slave: {
        type: 'tcp',
        host: '127.0.0.1',
        port: 5026,
        method: 'socket',
        deviceName: 'Modbus Slave Example',
        deviceType: 'default',
        pollPeriod: 5000,
        sendDataToThingsBoard: false,
        byteOrder: 'LITTLE',
        wordOrder: 'LITTLE',
        unitId: 0,
        values: {
          holding_registers: {
            attributes: [
              {
                address: 1,
                type: 'string',
                tag: 'sm',
                objectsCount: 1,
                value: 'ON',
              },
            ],
            timeseries: [
              {
                address: 2,
                type: '8int',
                tag: 'smm',
                objectsCount: 1,
                value: '12334',
              },
            ],
            attributeUpdates: [
              {
                tag: 'shared_attribute_write',
                type: '32int',
                functionCode: 6,
                objectsCount: 2,
                address: 29,
                value: 1243,
              },
            ],
            rpc: [
              {
                tag: 'setValue',
                type: 'bits',
                functionCode: 5,
                objectsCount: 1,
                address: 31,
                value: 1,
              },
            ],
          },
          coils_initializer: {
            attributes: [
              {
                address: 5,
                type: '8int',
                tag: 'coil',
                objectsCount: 1,
                value: 0,
              },
            ],
            timeseries: [],
            attributeUpdates: [],
            rpc: [],
          },
        },
      },
    },
    legacy: {
      master: {
        slaves: [
          {
            host: '127.0.0.1',
            port: 5021,
            type: 'tcp',
            method: 'socket',
            timeout: 35,
            byteOrder: 'LITTLE',
            wordOrder: 'LITTLE',
            retries: true,
            retryOnEmpty: true,
            retryOnInvalid: true,
            pollPeriod: 5000,
            unitId: 1,
            deviceName: 'Temp Sensor',
            deviceType: 'default',
            sendDataOnlyOnChange: true,
            connectAttemptTimeMs: 5000,
            connectAttemptCount: 5,
            waitAfterFailedAttemptsMs: 300000,
            attributes: [
              {
                tag: 'string_read',
                type: 'string',
                functionCode: 4,
                objectsCount: 4,
                address: 1,
              },
              {
                tag: 'bits_read',
                type: 'bits',
                functionCode: 4,
                objectsCount: 1,
                address: 5,
              },
              {
                tag: '16int_read',
                type: '16int',
                functionCode: 4,
                objectsCount: 1,
                address: 7,
              },
              {
                tag: '32int_read_divider',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 8,
                divider: 10,
              },
              {
                tag: '32int_read',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 11,
              },
              {
                tag: '64int_read',
                type: '64int',
                functionCode: 4,
                objectsCount: 4,
                address: 13,
              },
            ],
            timeseries: [
              {
                tag: '16uint_read',
                type: '16uint',
                functionCode: 4,
                objectsCount: 2,
                address: 18,
              },
              {
                tag: '32uint_read',
                type: '32uint',
                functionCode: 4,
                objectsCount: 4,
                address: 20,
              },
              {
                tag: '64uint_read',
                type: '64uint',
                functionCode: 4,
                objectsCount: 1,
                address: 24,
              },
              {
                tag: '16float_read',
                type: '16float',
                functionCode: 4,
                objectsCount: 1,
                address: 25,
              },
              {
                tag: '32float_read',
                type: '32float',
                functionCode: 4,
                objectsCount: 2,
                address: 26,
              },
              {
                tag: '64float_read',
                type: '64float',
                functionCode: 4,
                objectsCount: 4,
                address: 28,
              },
            ],
            attributeUpdates: [
              {
                tag: 'shared_attribute_write',
                type: '32int',
                functionCode: 6,
                objectsCount: 2,
                address: 29,
              },
            ],
            rpc: [
              {
                tag: 'setValue',
                type: 'bits',
                functionCode: 5,
                objectsCount: 1,
                address: 31,
              },
              {
                tag: 'getValue',
                type: 'bits',
                functionCode: 1,
                objectsCount: 1,
                address: 31,
              },
              {
                tag: 'setCPUFanSpeed',
                type: '32int',
                functionCode: 16,
                objectsCount: 2,
                address: 33,
              },
              {
                tag: 'getCPULoad',
                type: '32int',
                functionCode: 4,
                objectsCount: 2,
                address: 35,
              },
            ],
          },
        ],
      },
      slave: {
        type: 'tcp',
        host: '127.0.0.1',
        port: 5026,
        method: 'socket',
        deviceName: 'Modbus Slave Example',
        deviceType: 'default',
        pollPeriod: 5000,
        sendDataToThingsBoard: false,
        byteOrder: 'LITTLE',
        wordOrder: 'LITTLE',
        unitId: 0,
        values: {
          holding_registers: [
            {
              attributes: [
                {
                  address: 1,
                  type: 'string',
                  tag: 'sm',
                  objectsCount: 1,
                  value: 'ON',
                },
              ],
              timeseries: [
                {
                  address: 2,
                  type: 'int',
                  tag: 'smm',
                  objectsCount: 1,
                  value: '12334',
                },
              ],
              attributeUpdates: [
                {
                  tag: 'shared_attribute_write',
                  type: '32int',
                  functionCode: 6,
                  objectsCount: 2,
                  address: 29,
                  value: 1243,
                },
              ],
              rpc: [
                {
                  tag: 'setValue',
                  type: 'bits',
                  functionCode: 5,
                  objectsCount: 1,
                  address: 31,
                  value: 1,
                },
              ],
            },
          ],
          coils_initializer: [
            {
              attributes: [
                {
                  address: 5,
                  type: 'string',
                  tag: 'sm',
                  objectsCount: 1,
                  value: '12',
                },
              ],
              timeseries: [],
              attributeUpdates: [],
              rpc: [],
            },
          ],
        },
      },
    },
  },
  opcua: {
    '3.5.2': {
      server: {
        url: 'localhost:4840/freeopcua/server/',
        timeoutInMillis: 5000,
        scanPeriodInMillis: 3600000,
        pollPeriodInMillis: 5000,
        enableSubscriptions: true,
        subCheckPeriodInMillis: 100,
        showMap: false,
        security: 'Basic128Rsa15',
        identity: {
          type: 'anonymous',
        },
      },
      mapping: [
        {
          deviceNodePattern: 'Root\\.Objects\\.Device1',
          deviceNodeSource: 'path',
          deviceInfo: {
            deviceNameExpression: 'Device ${Root\\.Objects\\.Device1\\.serialNumber}',
            deviceNameExpressionSource: 'path',
            deviceProfileExpression: 'Device',
            deviceProfileExpressionSource: 'constant',
          },
          attributes: [
            {
              key: 'temperature °C',
              type: 'path',
              value: '${ns=2;i=5}',
            },
          ],
          timeseries: [
            {
              key: 'humidity',
              type: 'path',
              value: '${Root\\.Objects\\.Device1\\.TemperatureAndHumiditySensor\\.Humidity}',
            },
            {
              key: 'batteryLevel',
              type: 'path',
              value: '${Battery\\.batteryLevel}',
            },
          ],
          rpc_methods: [
            {
              method: 'multiply',
              arguments: [
                {
                  type: 'integer',
                  value: 2,
                },
                {
                  type: 'integer',
                  value: 4,
                },
              ],
            },
          ],
          attributes_updates: [
            {
              key: 'deviceName',
              type: 'path',
              value: 'Root\\.Objects\\.Device1\\.serialNumber',
            },
          ],
        },
      ],
    },
    legacy: {
      server: {
        name: 'OPC-UA Default Server',
        url: 'localhost:4840/freeopcua/server/',
        timeoutInMillis: 5000,
        scanPeriodInMillis: 5000,
        disableSubscriptions: false,
        subCheckPeriodInMillis: 100,
        showMap: false,
        security: 'Basic128Rsa15',
        identity: {
          type: 'anonymous',
        },
        mapping: [
          {
            deviceNodePattern: 'Root\\.Objects\\.Device1',
            deviceNamePattern: 'Device ${Root\\.Objects\\.Device1\\.serialNumber}',
            attributes: [
              {
                key: 'temperature °C',
                path: '${ns=2;i=5}',
              },
            ],
            timeseries: [
              {
                key: 'humidity',
                path: '${Root\\.Objects\\.Device1\\.TemperatureAndHumiditySensor\\.Humidity}',
              },
              {
                key: 'batteryLevel',
                path: '${Battery\\.batteryLevel}',
              },
            ],
            rpc_methods: [
              {
                method: 'multiply',
                arguments: [2, 4],
              },
            ],
            attributes_updates: [
              {
                attributeOnThingsBoard: 'deviceName',
                attributeOnDevice: 'Root\\.Objects\\.Device1\\.serialNumber',
              },
            ],
          },
        ],
      },
    },
  },
  bacnet: {
    '3.6.2': {
      application: {
        objectName: 'TB_gateway',
        host: '0.0.0.0',
        port: '47808',
        objectIdentifier: 599,
        maxApduLengthAccepted: 1476,
        segmentationSupported: 'segmentedBoth',
        vendorIdentifier: 15,
      },
      devices: [
        {
          deviceInfo: {
            deviceNameExpression: 'BACnet Device ${objectName}',
            deviceProfileExpression: 'default',
            deviceNameExpressionSource: 'expression',
            deviceProfileExpressionSource: 'constant',
          },
          host: '192.168.2.110',
          port: '47808',
          pollPeriod: 10000,
          attributes: [
            {
              key: 'temperature',
              objectType: 'analogOutput',
              objectId: '1',
              propertyId: 'presentValue',
            },
          ],
          timeseries: [
            {
              key: 'state',
              objectType: 'binaryValue',
              objectId: '1',
              propertyId: 'presentValue',
            },
          ],
          attributeUpdates: [
            {
              key: 'brightness',
              objectType: 'analogOutput',
              objectId: '1',
              propertyId: 'presentValue',
            },
          ],
          serverSideRpc: [
            {
              method: 'set_state',
              requestType: 'writeProperty',
              requestTimeout: 10000,
              objectType: 'binaryOutput',
              objectId: '1',
              propertyId: 'presentValue',
            },
            {
              method: 'get_state',
              requestType: 'readProperty',
              requestTimeout: 10000,
              objectType: 'binaryOutput',
              objectId: '1',
              propertyId: 'presentValue',
            },
          ],
        },
      ],
    },
    legacy: {
      general: {
        objectName: 'TB_gateway',
        address: '0.0.0.0:47808',
        objectIdentifier: 599,
        maxApduLengthAccepted: 1476,
        segmentationSupported: 'segmentedBoth',
        vendorIdentifier: 15,
      },
      devices: [
        {
          deviceName: 'BACnet Device ${objectName}',
          deviceType: 'default',
          address: '192.168.2.110:47808',
          pollPeriod: 10000,
          attributes: [
            {
              key: 'temperature',
              type: 'string',
              objectId: 'analogOutput:1',
              propertyId: 'presentValue',
            },
          ],
          timeseries: [
            {
              key: 'state',
              type: 'bool',
              objectId: 'binaryValue:1',
              propertyId: 'presentValue',
            },
          ],
          attributeUpdates: [
            {
              key: 'brightness',
              requestType: 'writeProperty',
              objectId: 'analogOutput:1',
              propertyId: 'presentValue',
            },
          ],
          serverSideRpc: [
            {
              method: 'set_state',
              requestType: 'writeProperty',
              requestTimeout: 10000,
              objectId: 'binaryOutput:1',
              propertyId: 'presentValue',
            },
            {
              method: 'get_state',
              requestType: 'readProperty',
              requestTimeout: 10000,
              objectId: 'binaryOutput:1',
              propertyId: 'presentValue',
            },
          ],
        },
      ],
    },
  },
  rest: {
    '3.7.2': {
      server: {
        host: '127.0.0.1',
        port: '5000',
        SSL: false,
        security: {
          cert: '~/ssl/cert.pem',
          key: '~/ssl/key.pem',
        },
      },
      mapping: [
        {
          endpoint: '/my_devices',
          HTTPMethods: ['POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'json',
            deviceInfo: {
              deviceNameExpressionSource: 'request',
              deviceNameExpression: '${sensorName}',
              deviceProfileExpressionSource: 'request',
              deviceProfileExpression: '${sensorType}',
            },
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
              {
                type: 'string',
                key: 'certificateNumber',
                value: '${certificateNumber}',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          endpoint: '/anon1',
          HTTPMethods: ['GET', 'POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'json',
            deviceInfo: {
              deviceNameExpressionSource: 'constant',
              deviceNameExpression: 'Device 2',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'default',
            },
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: 'Model2',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          endpoint: '/anon2',
          HTTPMethods: ['POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'custom',
            deviceInfo: {
              deviceNameExpressionSource: 'constant',
              deviceNameExpression: 'SuperAnonDevice',
              deviceProfileExpressionSource: 'constant',
              deviceProfileExpression: 'default',
            },
            extension: 'CustomRestUplinkConverter',
            extensionConfig: {
              key: 'Totaliser',
              datatype: 'float',
              fromByte: 0,
              toByte: 4,
              byteorder: 'big',
              signed: true,
              multiplier: 1,
            },
          },
        },
      ],
      requestsMapping: {
        attributeRequests: [
          {
            endpoint: '/sharedAttributes',
            type: 'shared',
            HTTPMethods: ['POST'],
            security: {
              type: 'anonymous',
            },
            timeout: 10,
            deviceNameExpression: '${deviceName}',
            attributeNameExpression: '${attribute}${attribute1}',
          },
        ],
        attributeUpdates: [
          {
            HTTPMethod: 'POST',
            SSLVerify: false,
            httpHeaders: {
              'CONTENT-TYPE': 'application/json',
            },
            security: {
              type: 'anonymous',
            },
            timeout: 0.5,
            tries: 3,
            allowRedirects: true,
            deviceNameFilter: 'SN.*',
            attributeFilter: '.*',
            requestUrlExpression: 'http://127.0.0.1:5001/',
            valueExpression: '{"deviceName":"${deviceName}","${attributeKey}":"${attributeValue}"}',
          },
        ],
        serverSideRpc: [
          {
            deviceNameFilter: '.*',
            methodFilter: 'echo',
            requestUrlExpression: 'http://127.0.0.1:5001/${deviceName}',
            responseTimeout: 1,
            HTTPMethod: 'GET',
            valueExpression: '${params}',
            timeout: 10,
            tries: 3,
            httpHeaders: {
              'Content-Type': 'application/json',
            },
            security: {
              type: 'anonymous',
            },
          },
          {
            deviceNameFilter: 'SN.*',
            methodFilter: 'post_attributes',
            requestUrlExpression: 'http://127.0.0.1:5000/my_devices',
            responseTimeout: 1,
            HTTPMethod: 'POST',
            valueExpression:
              '{"sensorName":"${deviceName}", "sensorModel":"${params.sensorModel}", "certificateNumber":"${params.certificateNumber}", "temp":"${params.temp}", "hum":"${params.hum}"}',
            timeout: 10,
            tries: 3,
            httpHeaders: {
              'Content-Type': 'application/json',
            },
            security: {
              type: 'anonymous',
            },
          },
          {
            deviceNameFilter: '.*',
            methodFilter: 'no-reply',
            requestUrlExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
            HTTPMethod: 'POST',
            valueExpression: '${params}',
            httpHeaders: {
              'Content-Type': 'application/json',
            },
            security: {
              type: 'anonymous',
            },
          },
        ],
      },
    },
    legacy: {
      host: '127.0.0.1',
      port: '5000',
      SSL: false,
      security: {
        cert: '~/ssl/cert.pem',
        key: '~/ssl/key.pem',
      },
      mapping: [
        {
          endpoint: '/my_devices',
          HTTPMethods: ['POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'json',
            deviceNameExpression: '${sensorName}',
            deviceTypeExpression: '${sensorType}',
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: '${sensorModel}',
              },
              {
                type: 'string',
                key: 'certificateNumber',
                value: '${certificateNumber}',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          endpoint: '/anon1',
          HTTPMethods: ['GET', 'POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'json',
            deviceNameExpression: 'Device 2',
            deviceTypeExpression: 'default',
            attributes: [
              {
                type: 'string',
                key: 'model',
                value: 'Model2',
              },
            ],
            timeseries: [
              {
                type: 'double',
                key: 'temperature',
                value: '${temp}',
              },
              {
                type: 'double',
                key: 'humidity',
                value: '${hum}',
              },
            ],
          },
        },
        {
          endpoint: '/anon2',
          HTTPMethods: ['POST'],
          security: {
            type: 'anonymous',
          },
          converter: {
            type: 'custom',
            deviceNameExpression: 'SuperAnonDevice',
            deviceTypeExpression: 'default',
            extension: 'CustomRestUplinkConverter',
            'extension-config': {
              key: 'Totaliser',
              datatype: 'float',
              fromByte: 0,
              toByte: 4,
              byteorder: 'big',
              signed: true,
              multiplier: 1,
            },
          },
        },
      ],
      attributeRequests: [
        {
          endpoint: '/sharedAttributes',
          type: 'shared',
          HTTPMethods: ['POST'],
          security: {
            type: 'anonymous',
          },
          timeout: 10,
          deviceNameExpression: '${deviceName}',
          attributeNameExpression: '${attribute}${attribute1}',
        },
      ],
      attributeUpdates: [
        {
          HTTPMethod: 'POST',
          SSLVerify: false,
          httpHeaders: {
            'CONTENT-TYPE': 'application/json',
          },
          security: {
            type: 'anonymous',
          },
          timeout: 0.5,
          tries: 3,
          allowRedirects: true,
          deviceNameFilter: 'SN.*',
          attributeFilter: '.*',
          requestUrlExpression: 'http://127.0.0.1:5001/',
          valueExpression: '{"deviceName":"${deviceName}","${attributeKey}":"${attributeValue}"}',
        },
      ],
      serverSideRpc: [
        {
          deviceNameFilter: '.*',
          methodFilter: 'echo',
          requestUrlExpression: 'http://127.0.0.1:5001/${deviceName}',
          responseTimeout: 1,
          HTTPMethod: 'GET',
          valueExpression: '${params}',
          timeout: 10,
          tries: 3,
          httpHeaders: {
            'Content-Type': 'application/json',
          },
          security: {
            type: 'anonymous',
          },
        },
        {
          deviceNameFilter: 'SN.*',
          methodFilter: 'post_attributes',
          requestUrlExpression: 'http://127.0.0.1:5000/my_devices',
          responseTimeout: 1,
          HTTPMethod: 'POST',
          valueExpression:
            '{"sensorName":"${deviceName}", "sensorModel":"${params.sensorModel}", "certificateNumber":"${params.certificateNumber}", "temp":"${params.temp}", "hum":"${params.hum}"}',
          timeout: 10,
          tries: 3,
          httpHeaders: {
            'Content-Type': 'application/json',
          },
          security: {
            type: 'anonymous',
          },
        },
        {
          deviceNameFilter: '.*',
          methodFilter: 'no-reply',
          requestUrlExpression: 'sensor/${deviceName}/request/${methodName}/${requestId}',
          HTTPMethod: 'POST',
          valueExpression: '${params}',
          httpHeaders: {
            'Content-Type': 'application/json',
          },
          security: {
            type: 'anonymous',
          },
        },
      ],
    },
  },
};
