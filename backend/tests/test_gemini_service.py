import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from services import gemini_service


class FakeModel:
    def __init__(self):
        self.prompt = ""

    def generate_content(self, prompt):
        self.prompt = prompt
        return SimpleNamespace(text="Rencana tindakan.")


class GeminiIncidentPromptTests(unittest.TestCase):
    def test_incident_prompt_uses_current_temperature_trigger_and_sensor_caveat(self):
        model = FakeModel()
        current_event = {
            "status": "CRITICAL",
            "trigger_reason": "temperature_critical",
            "gas_ppm": 10,
            "temperature": 42.0,
            "humidity": 40.0,
        }

        with patch.object(gemini_service, "_get_model", return_value=model):
            result = asyncio.run(gemini_service.generate_incident_plan([], current_event))

        self.assertEqual(result, "Rencana tindakan.")
        self.assertIn("Status=CRITICAL", model.prompt)
        self.assertIn("pemicu=temperature_critical", model.prompt)
        self.assertIn("bukan konsentrasi metana terkalibrasi", model.prompt)
        self.assertNotIn("Konsentrasi gas metana telah melampaui", model.prompt)


if __name__ == "__main__":
    unittest.main()
