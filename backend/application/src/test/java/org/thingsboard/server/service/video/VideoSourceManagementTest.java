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
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import static org.junit.Assert.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public class VideoSourceManagementTest {
    @Test
    public void catalogIsSharedAcrossTenantsAndKeepsOfflineAndOccupiedSources() {
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoCameraService service = new VideoCameraService(repository, mock(VideoPlaybackSessionManager.class), List.of(provider));
        when(repository.findByTenantIdAndDeviceId(any(), any())).thenReturn(Optional.empty());
        VideoSource online = new VideoSource(1, "online", "WVP_STREAM_PROXY", "live", "online", "node", true, false, false);
        VideoSource offline = new VideoSource(2, "offline", "WVP_STREAM_PROXY", "live", "offline", null, false, false, false);
        VideoSource occupied = new VideoSource(3, "occupied", "WVP_STREAM_PROXY", "live", "occupied", "node", true, false, false);
        when(provider.listSources(1, 20, "gate")).thenReturn(new VideoSourcePage(List.of(online, offline, occupied), 45, true));
        when(repository.isOccupied(eq("WVP_STREAM_PROXY"), eq("live"), eq("occupied"), any())).thenReturn(true);
        for (UUID tenant : List.of(UUID.randomUUID(), UUID.randomUUID())) {
            VideoSourcePage result = service.listSources(tenant, UUID.randomUUID(), 1, 20, "gate");
            assertEquals(3, result.data().size());
            assertEquals(45, result.total());
            assertTrue(result.hasNext());
            assertTrue(result.data().get(0).online());
            assertFalse(result.data().get(1).online());
            assertTrue(result.data().get(2).occupied());
            assertFalse(result.data().get(2).boundToCurrentDevice());
        }
        verify(provider, times(2)).listSources(1, 20, "gate");
    }
    @Test
    public void sharedSourcePreviewKeepsTenantAndUserOwnershipAndRejectsOccupancy() {
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        VideoPlaybackSessionManager sessions = mock(VideoPlaybackSessionManager.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoSourceRequest request = new VideoSourceRequest(1, "live", "one");
        when(provider.resolveSource(request)).thenReturn(new VideoSource(1, "name", "WVP_STREAM_PROXY", "live", "one", "node", false, false, false));
        VideoCameraService service = new VideoCameraService(repository, sessions, List.of(provider));
        for (UUID tenant : List.of(UUID.randomUUID(), UUID.randomUUID())) {
            UUID device = UUID.randomUUID(), user = UUID.randomUUID();
            service.preview(tenant, device, user, request);
            verify(sessions).startPreview(argThat(binding -> tenant.equals(binding.tenantId())
                    && device.equals(binding.tbDeviceId()) && "one".equals(binding.streamId())), eq(provider), eq(user));
        }
        when(repository.isOccupied(eq("WVP_STREAM_PROXY"), eq("live"), eq("one"), any())).thenReturn(true);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.preview(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), request)).getStatusCode());
        verify(sessions, times(2)).startPreview(any(), eq(provider), any());
    }

    @Test
    public void legacySaveWithoutOwnerStillValidatesSourceBeforeWriting() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID();
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        VideoPlaybackSessionManager sessions = mock(VideoPlaybackSessionManager.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoCameraBindingRequest request = new VideoCameraBindingRequest("cam", "WVP_STREAM_PROXY", null, null, "node", "live", "one", "hls", true);
        VideoCameraService service = new VideoCameraService(repository, sessions, List.of(provider));
        service.saveBinding(tenant, device, request);
        verify(provider).currentSource("live", "one");
        verify(repository).save(tenant, device, request);
        verify(sessions).invalidateDevice(tenant, device);
        when(provider.currentSource("live", "one")).thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND));
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.saveBinding(tenant, device, request)).getStatusCode());
        verify(repository, times(1)).save(any(), any(), any());
        verify(sessions, times(1)).invalidateDevice(any(), any());
    }

    @Test
    public void integrationFailureIsNotConvertedIntoEmptyCatalog() {
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        when(provider.listSources(0, 20, "")).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "WVP video integration is disabled"));
        VideoCameraService service = new VideoCameraService(repository, mock(VideoPlaybackSessionManager.class), List.of(provider));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.listSources(UUID.randomUUID(), UUID.randomUUID(), 0, 20, ""));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        assertEquals("WVP video integration is disabled", error.getReason());
        verifyNoInteractions(repository);
    }

    @Test
    public void selectionUsesServerSourceMetadataAndKeepsStableCameraCode() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID(), bindingId = UUID.randomUUID();
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        VideoPlaybackSessionManager sessions = mock(VideoPlaybackSessionManager.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoCameraService service = new VideoCameraService(repository, sessions, List.of(provider));
        VideoCameraBinding current = new VideoCameraBinding(bindingId, 1, 123, tenant, device, "stable-code", "WVP_STREAM_PROXY", null, null, "node-old", "live", "old", "hls", true);
        when(repository.findByTenantIdAndDeviceId(tenant, device)).thenReturn(Optional.of(current));
        when(provider.resolveSource(any())).thenReturn(new VideoSource(2, "name", "WVP_STREAM_PROXY", "live", "new", "node-new", false, false, false));
        when(repository.saveChecked(eq(tenant), eq(device), any(), eq(123L), eq(bindingId))).thenReturn(current);
        service.saveSelection(tenant, device, "changed-device-name", new VideoBindingSelection(2, "live", "new", 123L, bindingId));
        verify(repository).saveChecked(eq(tenant), eq(device), argThat(request -> request.cameraCode().equals("stable-code") && request.mediaServerId().equals("node-new") && request.streamId().equals("new")), eq(123L), eq(bindingId));
        verify(sessions).invalidateDevice(tenant, device);
    }
    @Test
    public void failedSaveDoesNotInvalidateExistingPlayback() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID();
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        VideoPlaybackSessionManager sessions = mock(VideoPlaybackSessionManager.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        when(provider.resolveSource(any())).thenReturn(new VideoSource(1, "name", "WVP_STREAM_PROXY", "live", "one", null, true, false, false));
        when(repository.findByTenantIdAndDeviceId(any(), any())).thenReturn(Optional.empty());
        when(repository.saveChecked(any(), any(), any(), any(), any())).thenThrow(new ResponseStatusException(HttpStatus.CONFLICT));
        VideoCameraService service = new VideoCameraService(repository, sessions, List.of(provider));
        assertThrows(ResponseStatusException.class, () -> service.saveSelection(tenant, device, "cam", new VideoBindingSelection(1, "live", "one", 0L, null)));
        verifyNoInteractions(sessions);
    }

    @Test
    public void sameSourceSavePreservesPtzAndRecordingIdentityButReplacementClearsIt() {
        UUID tenant = UUID.randomUUID(), device = UUID.randomUUID(), bindingId = UUID.randomUUID();
        VideoCameraBindingRepository repository = mock(VideoCameraBindingRepository.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoCameraService service = new VideoCameraService(repository, mock(VideoPlaybackSessionManager.class), List.of(provider));
        VideoCameraBinding current = new VideoCameraBinding(bindingId, 1, 123, tenant, device, "stable", "WVP_STREAM_PROXY",
                "gb-device", "gb-channel", "node-old", "live", "same", "hls", true);
        when(repository.findByTenantIdAndDeviceId(tenant, device)).thenReturn(Optional.of(current));
        when(repository.saveChecked(eq(tenant), eq(device), any(), eq(123L), eq(bindingId))).thenReturn(current);
        when(provider.resolveSource(any())).thenReturn(new VideoSource(1, "name", "WVP_STREAM_PROXY", "live", "same", "node-new", true, false, false));
        service.saveSelection(tenant, device, "renamed", new VideoBindingSelection(1, "live", "same", 123L, bindingId));
        verify(repository).saveChecked(eq(tenant), eq(device), argThat(request ->
                "gb-device".equals(request.providerDeviceId()) && "gb-channel".equals(request.providerChannelId())
                        && "node-new".equals(request.mediaServerId())), eq(123L), eq(bindingId));
        when(provider.resolveSource(any())).thenReturn(new VideoSource(2, "new", "WVP_STREAM_PROXY", "live", "replacement", "node-new", true, false, false));
        service.saveSelection(tenant, device, "renamed", new VideoBindingSelection(2, "live", "replacement", 123L, bindingId));
        verify(repository).saveChecked(eq(tenant), eq(device), argThat(request ->
                request.providerDeviceId() == null && request.providerChannelId() == null
                        && "replacement".equals(request.streamId())), eq(123L), eq(bindingId));
    }
}
