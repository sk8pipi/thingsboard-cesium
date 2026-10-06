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
package org.thingsboard.server.common.data.device.profile;

import org.junit.jupiter.api.Test;
import org.thingsboard.server.common.data.DeviceProfile;
import org.thingsboard.server.common.data.DeviceProfileInfo;
import static org.junit.jupiter.api.Assertions.*;

public class MonitorDeviceProfileTest {
    private DeviceProfile ordinary(String name) {
        DeviceProfile profile = new DeviceProfile();
        profile.setName(name);
        profile.setProfileData(new DeviceProfileData());
        return profile;
    }
    private DeviceProfile monitor() {
        DeviceProfile profile = ordinary("monitor");
        profile.getProfileData().setSystemType("MONITOR");
        profile.setProfileData(profile.getProfileData());
        return profile;
    }
    @Test
    public void namesDoNotGrantIdentityAndPublicSavesCannotForgeIt() {
        DeviceProfile ordinary = ordinary("monitor");
        assertFalse(MonitorDeviceProfile.isMonitor(ordinary));
        assertThrows(IllegalArgumentException.class, () -> MonitorDeviceProfile.validateUpdate(monitor(), null, false));
        assertThrows(IllegalArgumentException.class, () -> MonitorDeviceProfile.validateUpdate(ordinary, null, false));
    }
    @Test
    public void systemNameRoleAndDefaultFlagAreProtected() {
        DeviceProfile renamed = monitor();
        renamed.setName("other");
        assertThrows(IllegalArgumentException.class, () -> MonitorDeviceProfile.validateUpdate(renamed, monitor(), false));
        DeviceProfile promoted = monitor();
        promoted.setDefault(true);
        assertThrows(IllegalArgumentException.class, () -> MonitorDeviceProfile.validateUpdate(promoted, monitor(), false));
        DeviceProfile changed = monitor();
        changed.getProfileData().setSystemType("OTHER");
        assertThrows(IllegalArgumentException.class, () -> MonitorDeviceProfile.validateUpdate(changed, monitor(), false));
    }
    @Test
    public void olderClientCannotRemoveSystemIdentityByOmission() {
        DeviceProfile incoming = ordinary("monitor");
        MonitorDeviceProfile.validateUpdate(incoming, monitor(), false);
        assertTrue(MonitorDeviceProfile.isMonitor(incoming));
        assertEquals("MONITOR", new DeviceProfileInfo(incoming).getSystemType());
    }
}
