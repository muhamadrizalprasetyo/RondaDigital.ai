import asyncio
import os
import unittest
from datetime import datetime, timezone

from fastapi import BackgroundTasks, HTTPException

os.environ["JWT_SECRET"] = "test-only-signing-secret-with-32-bytes-minimum"

import api


class RequestStub:
    def __init__(self, authorization: str = ""):
        self.headers = {"Authorization": authorization} if authorization else {}


class ProtectedEndpointTests(unittest.TestCase):
    def assert_unauthorized(self, coroutine):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(coroutine)
        self.assertEqual(raised.exception.status_code, 401)

    def test_protected_read_endpoints_reject_missing_tokens(self):
        request = RequestStub()
        endpoints = [
            api.stream(request),
            api.get_telemetry(request),
            api.get_daily_stats(request),
            api.get_incidents(request),
            api.get_current_config(request),
            api.ai_predictive(request),
            api.ai_chat(api.ChatRequest(message="status"), request),
        ]
        for endpoint in endpoints:
            with self.subTest(endpoint=endpoint):
                self.assert_unauthorized(endpoint)

    def test_protected_write_endpoints_reject_missing_tokens(self):
        request = RequestStub()
        endpoints = [
            api.resolve_incident("incident-id", request, BackgroundTasks()),
            api.push_config(api.ConfigPayload(gas_warning_ppm=1200), request),
        ]
        for endpoint in endpoints:
            with self.subTest(endpoint=endpoint):
                self.assert_unauthorized(endpoint)

    def test_additional_protected_routes_reject_missing_tokens(self):
        request = RequestStub()
        endpoints = [
            api.get_report(request),
            api.list_zones(request),
            api.create_zone(api.ZoneCreate(name="Test"), request),
            api.update_zone("zone-id", api.ZoneUpdate(name="Updated"), request),
            api.delete_zone("zone-id", request),
            api.list_maintenance(request),
            api.create_maintenance(
                api.MaintenanceCreate(
                    device_id="device-1",
                    task="Inspection",
                    scheduled_at=datetime.now(timezone.utc),
                ),
                request,
            ),
            api.update_maintenance(
                "record-id",
                api.MaintenanceUpdate(status="completed"),
                request,
            ),
            api.delete_maintenance("record-id", request),
            api.list_activity(request),
        ]
        for endpoint in endpoints:
            with self.subTest(endpoint=endpoint):
                self.assert_unauthorized(endpoint)


if __name__ == "__main__":
    unittest.main()
