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
package org.thingsboard.server.service.video;

import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import static org.junit.Assert.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public class VideoBindingMutationTest {
    @Test
    public void sharedCatalogDoesNotPermitMutatingAnotherTenantsDevice() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(eq("SELECT id FROM device WHERE id = ? AND tenant_id = ? FOR UPDATE"), any(RowMapper.class), eq(device), eq(tenant))).thenReturn(List.of());
        VideoCameraBindingRepository repository = new VideoCameraBindingRepository(jdbc);
        VideoCameraBindingRequest request = new VideoCameraBindingRequest("cam", "WVP_STREAM_PROXY", null, null, null, "live", "one", "hls", true);
        assertEquals(org.springframework.http.HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> repository.saveChecked(tenant, device, request, 0L, null)).getStatusCode());
        assertThrows(ResponseStatusException.class, () -> repository.deleteChecked(tenant, device, 123L, UUID.randomUUID()));
        verify(jdbc, never()).queryForObject(contains("INSERT INTO video_camera_binding"), any(RowMapper.class), any(Object[].class));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    @Test
    public void absentAndRecreatedBindingsRejectStaleWrites() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(eq("SELECT id FROM device WHERE id = ? AND tenant_id = ? FOR UPDATE"), any(RowMapper.class), eq(device), eq(tenant))).thenReturn(List.of(device));
        VideoCameraBindingRepository repository = spy(new VideoCameraBindingRepository(jdbc));
        VideoCameraBinding recreated = new VideoCameraBinding(UUID.randomUUID(), 1, 100, tenant, device, "cam", "WVP_STREAM_PROXY", null, null, null, "live", "one", "hls", true);
        doReturn(Optional.of(recreated)).when(repository).findByTenantIdAndDeviceId(tenant, device);
        VideoCameraBindingRequest request = new VideoCameraBindingRequest("cam", "WVP_STREAM_PROXY", null, null, null, "live", "one", "hls", true);
        assertThrows(ResponseStatusException.class, () -> repository.saveChecked(tenant, device, request, 0L, null));
        assertThrows(ResponseStatusException.class, () -> repository.deleteChecked(tenant, device, 100L, UUID.randomUUID()));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }
    @Test
    public void occupancyRejectsAnotherDeviceEvenWithDifferentNode() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(eq("SELECT id FROM device WHERE id = ? AND tenant_id = ? FOR UPDATE"), any(RowMapper.class), eq(device), eq(tenant))).thenReturn(List.of(device));
        VideoCameraBindingRepository repository = spy(new VideoCameraBindingRepository(jdbc));
        doReturn(Optional.empty()).when(repository).findByTenantIdAndDeviceId(tenant, device);
        doReturn(true).when(repository).isOccupied("WVP_STREAM_PROXY", "live", "one", device);
        assertThrows(ResponseStatusException.class, () -> repository.saveChecked(tenant, device,
                new VideoCameraBindingRequest("cam", "WVP_STREAM_PROXY", null, null, "another-node", "live", "one", "hls", true), 0L, null));
    }
}
