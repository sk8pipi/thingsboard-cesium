/**
 * Copyright © 2016-2025 The Thingsboard Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.thingsboard.server.dao.device;

import org.junit.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.thingsboard.server.common.data.DeviceProfile;
import org.thingsboard.server.common.data.device.profile.DeviceProfileData;
import org.thingsboard.server.common.data.id.DeviceProfileId;
import org.thingsboard.server.common.data.id.TenantId;
import org.thingsboard.server.exception.DataValidationException;
import java.util.UUID;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class MonitorProfileServiceProtectionTest {
    private DeviceProfile profile(TenantId tenant, boolean system) {
        DeviceProfile result = new DeviceProfile(new DeviceProfileId(UUID.randomUUID()));
        result.setTenantId(tenant);
        result.setName("monitor");
        DeviceProfileData data = new DeviceProfileData();
        if (system) data.setSystemType("MONITOR");
        result.setProfileData(data);
        return result;
    }
    @Test
    public void protectsDeletionDefaultAndValidationBypass() {
        TenantId tenant = new TenantId(UUID.randomUUID());
        DeviceProfile existing = profile(tenant, true);
        DeviceProfileDao dao = mock(DeviceProfileDao.class);
        when(dao.findById(tenant, existing.getId().getId())).thenReturn(existing);
        DeviceProfileServiceImpl service = new DeviceProfileServiceImpl();
        ReflectionTestUtils.setField(service, "deviceProfileDao", dao);
        assertThrows(DataValidationException.class, () -> service.deleteEntity(tenant, existing.getId(), false));
        assertThrows(DataValidationException.class, () -> service.setDefaultDeviceProfile(tenant, existing.getId()));
        DeviceProfile renamed = new DeviceProfile(existing);
        renamed.setName("other");
        assertThrows(DataValidationException.class, () -> service.saveDeviceProfile(renamed, false, false));
        verify(dao, never()).removeById(any(), any());
        verify(dao, never()).saveAndFlush(any(), any());
    }
    @Test
    public void initializationIsIdempotentAndNeverAdoptsOrdinaryNameCollision() {
        TenantId tenant = new TenantId(UUID.randomUUID());
        DeviceProfile ordinary = profile(tenant, false);
        DeviceProfile monitor = profile(tenant, true);
        DeviceProfileDao dao = mock(DeviceProfileDao.class);
        DeviceProfileServiceImpl service = new DeviceProfileServiceImpl();
        ReflectionTestUtils.setField(service, "deviceProfileDao", dao);
        when(dao.findByName(tenant, "monitor")).thenReturn(ordinary);
        assertThrows(DataValidationException.class, () -> service.ensureMonitorDeviceProfile(tenant));
        when(dao.findByName(tenant, "monitor")).thenReturn(monitor);
        assertEquals(monitor.getId(), service.ensureMonitorDeviceProfile(tenant).getId());
        assertEquals(monitor.getId(), service.ensureMonitorDeviceProfile(tenant).getId());
        verify(dao, never()).saveAndFlush(any(), any());
    }
}
