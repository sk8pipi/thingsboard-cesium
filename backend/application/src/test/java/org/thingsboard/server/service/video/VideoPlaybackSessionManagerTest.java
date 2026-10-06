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
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public class VideoPlaybackSessionManagerTest {
    private final UUID tenant = UUID.randomUUID();
    private final UUID device = UUID.randomUUID();
    private final UUID user = UUID.randomUUID();

    private VideoCameraBinding binding(String stream) {
        return new VideoCameraBinding(UUID.randomUUID(), 1, 1, tenant, device, "cam", "WVP_STREAM_PROXY", null, null, "node", "live", stream, "hls", true);
    }
    private VideoPlaybackInfo playback(VideoCameraBinding binding) {
        return new VideoPlaybackInfo(device.toString(), binding.cameraCode(), binding.provider(), "live", binding.streamId(), true,
                "/video-stream/live/" + binding.streamId() + "/hls.m3u8", "hls", "/video-stream/live/" + binding.streamId() + "/hls.m3u8",
                "", "", null, VideoStreamStatus.READY, 0, 0, new VideoPlaybackAlternates("", ""));
    }
    @Test
    public void previewAndLiveShareSourceButReleaseIndependently() {
        TaskScheduler scheduler = mock(TaskScheduler.class);
        AtomicReference<Runnable> stop = new AtomicReference<>();
        when(scheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(call -> {
            stop.set(call.getArgument(0)); return mock(ScheduledFuture.class);
        });
        VideoProvider provider = mock(VideoProvider.class);
        VideoCameraBinding binding = binding("one");
        when(provider.startPlayback(any(), any())).thenAnswer(call -> playback(call.getArgument(0)));
        VideoPlaybackSessionManager manager = new VideoPlaybackSessionManager(scheduler, 900, 20, 5);
        VideoPlaybackInfo preview = manager.startPreview(binding, provider, user);
        VideoPlaybackInfo live = manager.startPlayback(binding, provider, user, new VideoPlayRequest("hls", "main"));
        assertEquals(2, live.activeSessions());
        assertTrue(preview.expiresAt() <= System.currentTimeMillis() + 180_000);
        verify(provider, times(1)).startPlayback(any(), any());
        manager.releaseSession(tenant, device, user, preview.sessionId(), true);
        verifyNoInteractions(scheduler);
        assertThrows(ResponseStatusException.class, () -> manager.releaseSession(tenant, device, UUID.randomUUID(), live.sessionId(), false));
        manager.releaseSession(tenant, device, user, live.sessionId(), false);
        stop.get().run();
        verify(provider, times(1)).stopPlayback(binding);
    }
    @Test
    public void changingBindingDoesNotLetLateReleaseStopNewSource() {
        TaskScheduler scheduler = mock(TaskScheduler.class);
        AtomicReference<Runnable> stop = new AtomicReference<>();
        when(scheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(call -> {
            stop.set(call.getArgument(0)); return mock(ScheduledFuture.class);
        });
        VideoProvider provider = mock(VideoProvider.class);
        when(provider.startPlayback(any(), any())).thenAnswer(call -> playback(call.getArgument(0)));
        VideoPlaybackSessionManager manager = new VideoPlaybackSessionManager(scheduler, 900, 20, 5);
        VideoCameraBinding old = binding("old");
        VideoPlaybackInfo oldLease = manager.startPlayback(old, provider, user, new VideoPlayRequest("hls", "main"));
        manager.invalidateDevice(tenant, device);
        VideoCameraBinding next = binding("new");
        manager.startPlayback(next, provider, user, new VideoPlayRequest("hls", "main"));
        manager.releaseSession(tenant, device, user, oldLease.sessionId(), false);
        stop.get().run();
        verify(provider).stopPlayback(old);
        verify(provider, never()).stopPlayback(next);
    }
    @Test
    public void invalidatingLiveBindingPreservesPreviewAndRejectsWrongPurpose() {
        VideoProvider provider = mock(VideoProvider.class);
        when(provider.startPlayback(any(), any())).thenAnswer(call -> playback(call.getArgument(0)));
        TaskScheduler scheduler = mock(TaskScheduler.class);
        VideoPlaybackSessionManager manager = new VideoPlaybackSessionManager(scheduler, 900, 20, 5);
        VideoPlaybackInfo preview = manager.startPreview(binding("one"), provider, user);
        manager.startPlayback(binding("one"), provider, user, new VideoPlayRequest("hls", "main"));
        manager.invalidateDevice(tenant, device);
        verifyNoInteractions(scheduler);
        assertThrows(ResponseStatusException.class, () -> manager.releaseSession(tenant, device, user, preview.sessionId(), false));
        manager.releaseSession(tenant, device, user, preview.sessionId(), true);
        verify(scheduler).schedule(any(Runnable.class), any(Instant.class));
    }

    @Test
    public void failedStartSchedulesCleanupWithoutLeases() {
        TaskScheduler scheduler = mock(TaskScheduler.class);
        AtomicReference<Runnable> stop = new AtomicReference<>();
        when(scheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(call -> {
            stop.set(call.getArgument(0)); return mock(ScheduledFuture.class);
        });
        VideoProvider provider = mock(VideoProvider.class);
        when(provider.startPlayback(any(), any())).thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.BAD_GATEWAY));
        VideoPlaybackSessionManager manager = new VideoPlaybackSessionManager(scheduler, 900, 20, 5);
        VideoCameraBinding binding = binding("failed");
        assertThrows(ResponseStatusException.class, () -> manager.startPreview(binding, provider, user));
        assertNotNull(stop.get());
        stop.get().run();
        verify(provider).stopPlayback(binding);
    }

    @Test
    public void upstreamStopAndNewStartAreSerialized() throws Exception {
        TaskScheduler scheduler = mock(TaskScheduler.class);
        AtomicReference<Runnable> stop = new AtomicReference<>();
        when(scheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(call -> {
            stop.set(call.getArgument(0)); return mock(ScheduledFuture.class);
        });
        VideoProvider provider = mock(VideoProvider.class);
        when(provider.startPlayback(any(), any())).thenAnswer(call -> playback(call.getArgument(0)));
        java.util.concurrent.CountDownLatch stopping = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch release = new java.util.concurrent.CountDownLatch(1);
        doAnswer(call -> { stopping.countDown(); if (!release.await(5, java.util.concurrent.TimeUnit.SECONDS)) throw new AssertionError("stop timeout"); return null; }).when(provider).stopPlayback(any());
        VideoPlaybackSessionManager manager = new VideoPlaybackSessionManager(scheduler, 900, 20, 5);
        VideoCameraBinding binding = binding("serial");
        VideoPlaybackInfo first = manager.startPreview(binding, provider, user);
        manager.releaseSession(tenant, device, user, first.sessionId(), true);
        java.util.concurrent.CompletableFuture<Void> stopFuture = java.util.concurrent.CompletableFuture.runAsync(stop.get());
        assertTrue(stopping.await(5, java.util.concurrent.TimeUnit.SECONDS));
        java.util.concurrent.CompletableFuture<VideoPlaybackInfo> next = java.util.concurrent.CompletableFuture.supplyAsync(() -> manager.startPreview(binding, provider, user));
        try {
            assertThrows(java.util.concurrent.TimeoutException.class, () -> next.get(150, java.util.concurrent.TimeUnit.MILLISECONDS));
            verify(provider, times(1)).startPlayback(any(), any());
        } finally { release.countDown(); }
        stopFuture.get(5, java.util.concurrent.TimeUnit.SECONDS);
        next.get(5, java.util.concurrent.TimeUnit.SECONDS);
        verify(provider, times(2)).startPlayback(any(), any());
    }
}
