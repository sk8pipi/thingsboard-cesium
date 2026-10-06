/**
 * Copyright © 2016-2025 The Thingsboard Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 */
package org.thingsboard.server.service.video;

import org.junit.AfterClass;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;

import java.util.UUID;
import java.util.List;

import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class VideoBindingOccupancyTest {
    private static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>("postgres:13-alpine");
    private static JdbcTemplate jdbc;
    private static VideoCameraBindingRepository repository;
    private final UUID tenant = UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();
    private final UUID candidate = UUID.randomUUID();

    @BeforeClass
    public static void startIsolatedDatabase() {
        DATABASE.start();
        jdbc = new JdbcTemplate(new DriverManagerDataSource(DATABASE.getJdbcUrl(), DATABASE.getUsername(), DATABASE.getPassword()));
        jdbc.execute("CREATE TABLE device (id uuid PRIMARY KEY, tenant_id uuid NOT NULL)");
        repository = new VideoCameraBindingRepository(jdbc);
        ReflectionTestUtils.setField(repository, "autoInitializeSchema", true);
        repository.initializeSchema();
        // Reproduce legacy tables without cascading foreign keys. Only this disposable DB is changed.
        jdbc.execute("ALTER TABLE video_camera_binding DROP CONSTRAINT fk_video_camera_binding_device");
    }

    @AfterClass
    public static void stopIsolatedDatabase() {
        DATABASE.stop();
    }

    @Before
    public void reset() {
        jdbc.execute("TRUNCATE video_camera_binding, device");
        jdbc.update("INSERT INTO device VALUES (?, ?), (?, ?)", owner, tenant, candidate, tenant);
    }

    private UUID seedBinding(boolean enabled) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO video_camera_binding
                (id, created_time, updated_time, tenant_id, tb_device_id, camera_code, provider, stream_app, stream_id, preferred_protocol, enabled)
                VALUES (?, 1, 1, ?, ?, 'owner-camera', 'WVP_STREAM_PROXY', 'live', 'shared', 'hls', ?)
                """, id, tenant, owner, enabled);
        return id;
    }

    @Test
    public void validBindingsReserveTheSourceIncludingDisabledBindings() {
        seedBinding(false);
        assertTrue(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
        assertFalse(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", owner));
        assertFalse(repository.isOccupied("WVP_STREAM_PROXY", "other", "shared", candidate));
    }

    @Test
    public void deletedDeviceDoesNotLeaveAnInvisibleReservation() {
        seedBinding(true);
        jdbc.update("DELETE FROM device WHERE id = ?", owner);
        assertFalse(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
        assertEquals(Integer.valueOf(1), jdbc.queryForObject("SELECT count(*) FROM video_camera_binding", Integer.class));
    }

    @Test
    public void oldTenantBindingDoesNotReserveADeviceTransferredToAnotherTenant() {
        seedBinding(true);
        jdbc.update("UPDATE device SET tenant_id = ? WHERE id = ?", UUID.randomUUID(), owner);
        assertFalse(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
    }

    @Test
    public void genuineOtherTenantBindingStillReservesTheSource() {
        seedBinding(true);
        UUID otherTenant = UUID.randomUUID();
        jdbc.update("UPDATE device SET tenant_id = ? WHERE id = ?", otherTenant, owner);
        jdbc.update("UPDATE video_camera_binding SET tenant_id = ? WHERE tb_device_id = ?", otherTenant, owner);
        assertTrue(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
    }

    @Test
    public void unbindReleasesReservationAndTheSameDeviceCanBindAgain() {
        UUID bindingId = seedBinding(true);
        assertTrue(repository.deleteChecked(tenant, owner, 1L, bindingId));
        assertTrue(repository.findByTenantIdAndDeviceId(tenant, owner).isEmpty());
        assertFalse(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
        VideoCameraBinding saved = repository.saveChecked(tenant, owner,
                new VideoCameraBindingRequest("owner-camera", "WVP_STREAM_PROXY", null, null, null, "live", "shared", "hls", true), 0L, null);
        assertEquals(owner, saved.tbDeviceId());
        assertTrue(repository.isOccupied("WVP_STREAM_PROXY", "live", "shared", candidate));
    }

    @Test
    public void unbindInvalidatesLiveSessionsAndRejectsPlaybackUsingAnOldBindingSnapshot() {
        UUID bindingId = seedBinding(true);
        VideoCameraBinding oldBinding = repository.findByTenantIdAndDeviceId(tenant, owner).orElseThrow();
        VideoPlaybackSessionManager sessions = mock(VideoPlaybackSessionManager.class);
        WvpVideoProvider provider = mock(WvpVideoProvider.class);
        when(provider.providerType()).thenReturn("WVP_STREAM_PROXY");
        VideoCameraService service = new VideoCameraService(repository, sessions, List.of(provider));
        service.deleteSelection(tenant, owner, 1L, bindingId);
        verify(sessions).invalidateDevice(tenant, owner);
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.startPlayback(oldBinding, UUID.randomUUID(), null)).getStatusCode());
        verifyNoMoreInteractions(sessions);
        verify(provider, never()).startPlayback(any(), any());
    }
}
