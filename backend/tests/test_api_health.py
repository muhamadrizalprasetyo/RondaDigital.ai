import asyncio
import json
import os
import unittest
from unittest.mock import patch

from fastapi.responses import JSONResponse

os.environ["JWT_SECRET"] = "test-only-signing-secret-with-32-bytes-minimum"

import api


class FakeDatabase:
    def __init__(self, fail=False):
        self.fail = fail

    async def command(self, name):
        if self.fail:
            raise ConnectionError("MongoDB unavailable")
        return {"ok": 1}


class FakeMqttClient:
    def is_connected(self):
        return True


class HealthTests(unittest.TestCase):
    def test_health_is_ok_when_all_dependencies_are_connected(self):
        with (
            patch.object(api, "get_db", return_value=FakeDatabase()),
            patch.object(api, "mqtt_listener_connected", return_value=True),
            patch.object(api, "_publish_client", FakeMqttClient()),
        ):
            response = asyncio.run(api.health())

        self.assertEqual(response["status"], "ok")
        self.assertEqual(set(response["dependencies"].values()), {"up"})

    def test_health_returns_503_when_a_dependency_is_unavailable(self):
        with (
            patch.object(api, "get_db", return_value=FakeDatabase(fail=True)),
            patch.object(api, "mqtt_listener_connected", return_value=False),
            patch.object(api, "_publish_client", None),
        ):
            response = asyncio.run(api.health())

        self.assertIsInstance(response, JSONResponse)
        self.assertEqual(response.status_code, 503)
        body = json.loads(response.body)
        self.assertEqual(body["status"], "degraded")
        self.assertEqual(body["dependencies"]["mongodb"], "down")


if __name__ == "__main__":
    unittest.main()
