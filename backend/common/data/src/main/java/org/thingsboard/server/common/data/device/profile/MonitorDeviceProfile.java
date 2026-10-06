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

import org.thingsboard.server.common.data.DeviceProfile;

/** Server-owned identity; an ordinary same-name profile is never a monitor. */
public final class MonitorDeviceProfile {
    public static final String NAME = "monitor";
    public static final String SYSTEM_TYPE = "MONITOR";
    private MonitorDeviceProfile() {}

    public static boolean isMonitor(DeviceProfile profile) {
        return profile != null && profile.getProfileData() != null
                && SYSTEM_TYPE.equals(profile.getProfileData().getSystemType());
    }

    public static void validateUpdate(DeviceProfile profile, DeviceProfile persisted, boolean systemCreation) {
        String role = profile.getProfileData() == null ? null : profile.getProfileData().getSystemType();
        if (isMonitor(persisted)) {
            if (!NAME.equals(profile.getName()) || (role != null && !SYSTEM_TYPE.equals(role)) || profile.isDefault() || profile.getProfileData() == null) {
                throw new IllegalArgumentException("System monitor profile name, role and default flag are immutable");
            }
            // Older clients rebuild profileData without the server-owned field.
            profile.getProfileData().setSystemType(SYSTEM_TYPE);
            profile.setProfileData(profile.getProfileData());
        } else if (!systemCreation && role != null) {
            throw new IllegalArgumentException("System profile role may only be assigned by the server");
        } else if (!systemCreation && NAME.equals(profile.getName()) && (persisted == null || !NAME.equals(persisted.getName()))) {
            throw new IllegalArgumentException("monitor is reserved for the system monitor profile");
        }
    }
}
