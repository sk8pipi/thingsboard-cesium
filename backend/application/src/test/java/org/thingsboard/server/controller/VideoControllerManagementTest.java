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
package org.thingsboard.server.controller;

import org.junit.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import org.thingsboard.server.common.data.Device;
import org.thingsboard.server.common.data.DeviceProfile;
import org.thingsboard.server.common.data.device.profile.DeviceProfileData;
import org.thingsboard.server.common.data.id.DeviceId;
import org.thingsboard.server.common.data.id.DeviceProfileId;
import org.thingsboard.server.common.data.id.TenantId;
import org.thingsboard.server.dao.device.DeviceProfileService;
import org.thingsboard.server.service.security.permission.Operation;
import org.thingsboard.server.service.video.*;
import java.util.UUID;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class VideoControllerManagementTest {
    private static class Controller extends VideoController {
        final Device device;
        Operation checked;
        Controller(VideoCameraService service, Device device) {
            super(service, mock(VideoAdvancedService.class)); this.device = device;
        }
        @Override Device checkDeviceId(DeviceId id, Operation operation) { checked = operation; return device; }
    }
    @Test
    public void managementRequiresActualSystemProfileAndDeviceWrite() throws Exception {
        TenantId tenant = new TenantId(UUID.randomUUID());
        Device device = new Device(new DeviceId(UUID.randomUUID()));
        device.setTenantId(tenant);
        device.setDeviceProfileId(new DeviceProfileId(UUID.randomUUID()));
        VideoCameraService service = mock(VideoCameraService.class);
        Controller controller = new Controller(service, device);
        DeviceProfileService profiles = mock(DeviceProfileService.class);
        ReflectionTestUtils.setField(controller, "deviceProfileService", profiles);
        DeviceProfile ordinary = new DeviceProfile(device.getDeviceProfileId());
        ordinary.setName("monitor");
        ordinary.setProfileData(new DeviceProfileData());
        when(profiles.findDeviceProfileById(tenant, device.getDeviceProfileId())).thenReturn(ordinary);
        assertThrows(ResponseStatusException.class, () -> controller.managementBinding(device.getId().getId().toString()));
        assertThrows(ResponseStatusException.class, () -> controller.listSources(device.getId().getId().toString(), 0, 20, ""));
        assertThrows(ResponseStatusException.class, () -> controller.preview(device.getId().getId().toString(), new VideoSourceRequest(1, "live", "one")));
        assertThrows(ResponseStatusException.class, () -> controller.saveSelection(device.getId().getId().toString(), new VideoBindingSelection(1, "live", "one", 0L, null)));
        assertEquals(Operation.WRITE, controller.checked);
        verifyNoInteractions(service);
        ordinary.getProfileData().setSystemType("MONITOR");
        ordinary.setProfileData(ordinary.getProfileData());
        controller.managementBinding(device.getId().getId().toString());
        verify(service).managementState(tenant.getId(), device.getId().getId());
        assertEquals("hasAuthority('TENANT_ADMIN')", VideoController.class.getMethod("managementBinding", String.class).getAnnotation(PreAuthorize.class).value());
        assertEquals("hasAuthority('TENANT_ADMIN')", VideoController.class.getMethod("listSources", String.class, int.class, int.class, String.class).getAnnotation(PreAuthorize.class).value());
        assertEquals("hasAuthority('TENANT_ADMIN')", VideoController.class.getMethod("preview", String.class, VideoSourceRequest.class).getAnnotation(PreAuthorize.class).value());
        assertEquals("hasAuthority('TENANT_ADMIN')", VideoController.class.getMethod("saveSelection", String.class, VideoBindingSelection.class).getAnnotation(PreAuthorize.class).value());
    }
}
