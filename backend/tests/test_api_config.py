import asyncio
import os
import unittest
from datetime import datetime, timedelta, timezone

from pydantic import ValidationError

os.environ["JWT_SECRET"] = "test-only-signing-secret-with-32-bytes-minimum"

import api
from fastapi import HTTPException


class RequestStub:
    def __init__(self, authorization: str):
        self.headers = {"Authorization": authorization}


class ConfigValidationTests(unittest.TestCase):
    def setUp(self):
        api._active_config.update({
            "gas_warning_ppm": 1500,
            "gas_critical_ppm": 2500,
            "temp_warning_c": 35.0,
            "temp_critical_c": 40.0,
            "update_interval_sec": 10,
        })
        token = api.create_access_token({"sub": "admin@example.test"})
        self.request = RequestStub(f"Bearer {token}")

    def test_timezone_naive_and_aware_datetimes_are_normalized_to_utc(self):
        naive = datetime(2026, 1, 1, 12)
        local_aware = datetime(2026, 1, 1, 12, tzinfo=timezone(timedelta(hours=7)))

        self.assertEqual(api._as_utc(naive).utcoffset(), timezone.utc.utcoffset(naive))
        self.assertEqual(
            api._as_utc(local_aware),
            datetime(2026, 1, 1, 5, tzinfo=timezone.utc),
        )

    def test_config_rejects_non_increasing_warning_and_critical_thresholds(self):
        invalid_configs = (
            api.ConfigPayload(gas_warning_ppm=2500),
            api.ConfigPayload(temp_warning_c=40.0),
        )

        for config in invalid_configs:
            with self.subTest(config=config), self.assertRaises(HTTPException) as raised:
                asyncio.run(api.push_config(config, self.request))
            self.assertEqual(raised.exception.status_code, 422)

    def test_config_rejects_network_fields_not_supported_by_firmware(self):
        with self.assertRaises(ValidationError):
            api.ConfigPayload.model_validate({"wifi_ssid": "not-supported"})


if __name__ == "__main__":
    unittest.main()
