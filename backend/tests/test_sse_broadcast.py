import asyncio
import unittest
from unittest.mock import AsyncMock, patch

import mqtt_listener
from mqtt_listener import broadcast_sse, subscribe_sse, unsubscribe_sse


class FakeTelemetryCollection:
    def __init__(self):
        self.document = None

    async def insert_one(self, document):
        self.document = document
        return type("InsertResult", (), {"inserted_id": "test-incident"})()


class FakeDatabase:
    def __init__(self):
        self.telemetry = FakeTelemetryCollection()
        self.incidents = FakeTelemetryCollection()

    def __getitem__(self, collection):
        if collection == "telemetry_logs":
            return self.telemetry
        if collection == "incident_logs":
            return self.incidents
        raise KeyError(collection)


class SseBroadcastTests(unittest.TestCase):
    def test_event_is_delivered_to_each_subscriber(self):
        async def receive_from_both():
            first = subscribe_sse()
            second = subscribe_sse()
            event = {"type": "telemetry", "device_id": "wemos-zone1"}
            try:
                broadcast_sse(event)
                return await asyncio.gather(first.get(), second.get())
            finally:
                unsubscribe_sse(first)
                unsubscribe_sse(second)

        self.assertEqual(
            asyncio.run(receive_from_both()),
            [
                {"type": "telemetry", "device_id": "wemos-zone1"},
                {"type": "telemetry", "device_id": "wemos-zone1"},
            ],
        )

    def test_telemetry_without_status_is_not_saved_or_broadcast_as_normal(self):
        async def process_message():
            subscriber = subscribe_sse()
            database = FakeDatabase()
            try:
                with patch.object(mqtt_listener, "get_db", return_value=database):
                    await mqtt_listener._handle_telemetry({"device_id": "wemos-zone1"})
                return database.telemetry.document, await subscriber.get()
            finally:
                unsubscribe_sse(subscriber)

        document, event = asyncio.run(process_message())
        self.assertEqual(document["status"], "UNKNOWN")
        self.assertEqual(event["status"], "UNKNOWN")

    def test_warning_alert_is_logged_without_critical_notifications(self):
        async def process_message():
            subscriber = subscribe_sse()
            database = FakeDatabase()
            try:
                with (
                    patch.object(mqtt_listener, "get_db", return_value=database),
                    patch.object(mqtt_listener, "generate_incident_plan", new_callable=AsyncMock) as generate_plan,
                    patch.object(mqtt_listener, "send_critical_alert", new_callable=AsyncMock) as send_alert,
                ):
                    await mqtt_listener._handle_alert({
                        "status": "WARNING",
                        "device_id": "wemos-zone1",
                        "gas_ppm": 692,
                        "temperature": 32.8,
                        "humidity": 72,
                    })
                return database.incidents.document, await subscriber.get(), generate_plan, send_alert
            finally:
                unsubscribe_sse(subscriber)

        incident, event, generate_plan, send_alert = asyncio.run(process_message())
        self.assertEqual(incident["severity"], "WARNING")
        self.assertEqual(incident["peak_gas_ppm"], 692)
        self.assertFalse(incident["resolved"])
        self.assertEqual(event["type"], "alert")
        self.assertEqual(event["status"], "WARNING")
        generate_plan.assert_not_awaited()
        send_alert.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
