import asyncio
import unittest
from unittest.mock import patch

from services import fonnte_notifier


class FakeResponse:
    status_code = 200

    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self.payload


class FakeAsyncClient:
    def __init__(self, response):
        self.response = response
        self.request = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, traceback):
        return None

    async def post(self, url, **kwargs):
        self.request = (url, kwargs)
        return self.response


class FonnteNotificationTests(unittest.TestCase):
    def test_critical_alert_uses_fonnte_and_keeps_temperature_trigger(self):
        client = FakeAsyncClient(FakeResponse({"status": True}))
        with (
            patch.object(fonnte_notifier, "FONNTE_TOKEN", "test-token"),
            patch.object(fonnte_notifier, "FONNTE_TARGET", "628123456789"),
            patch.object(fonnte_notifier, "FRONTEND_BASE_URL", "https://monitor.example"),
            patch.object(fonnte_notifier.httpx, "AsyncClient", return_value=client),
        ):
            sent = asyncio.run(fonnte_notifier.send_critical_alert(
                "device-1",
                gas_ppm=10,
                temperature=42.0,
                humidity=40.0,
                location="Zone 1",
                trigger_reason="temperature_critical",
            ))

        self.assertTrue(sent)
        url, request = client.request
        self.assertEqual(url, "https://api.fonnte.com/send")
        self.assertEqual(request["headers"], {"Authorization": "test-token"})
        self.assertEqual(request["data"]["target"], "628123456789")
        self.assertIn("Status: KRITIS", request["data"]["message"])
        self.assertIn("temperature_critical", request["data"]["message"])
        self.assertIn("Estimasi LPG MQ-2: 10 PPM", request["data"]["message"])
        self.assertIn("https://monitor.example/alerts", request["data"]["message"])

    def test_api_rejection_returns_false(self):
        client = FakeAsyncClient(FakeResponse({"status": False}))
        with (
            patch.object(fonnte_notifier, "FONNTE_TOKEN", "test-token"),
            patch.object(fonnte_notifier, "FONNTE_TARGET", "628123456789"),
            patch.object(fonnte_notifier.httpx, "AsyncClient", return_value=client),
        ):
            sent = asyncio.run(fonnte_notifier.send_resolution_notification(
                "device-1",
                "incident-1",
            ))

        self.assertFalse(sent)

    def test_missing_credentials_skips_request(self):
        with (
            patch.object(fonnte_notifier, "FONNTE_TOKEN", ""),
            patch.object(fonnte_notifier, "FONNTE_TARGET", ""),
            patch.object(fonnte_notifier.httpx, "AsyncClient") as async_client,
        ):
            sent = asyncio.run(fonnte_notifier.send_critical_alert(
                "device-1", 10, 42.0, 40.0
            ))

        self.assertFalse(sent)
        async_client.assert_not_called()


if __name__ == "__main__":
    unittest.main()
