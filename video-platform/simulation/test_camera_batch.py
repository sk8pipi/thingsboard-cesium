import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('registration', Path(__file__).with_name('register-camera-batch.py'))
registration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(registration)


class RegistrationTests(unittest.TestCase):
    def test_unique_specs_and_supported_capabilities(self):
        sources = [registration.source_spec(n) for n in range(2, 21)]
        self.assertEqual(len({(s['app'], s['stream']) for s in sources}), 19)
        for source in sources:
            self.assertFalse(source['enableMp4'])
            self.assertNotIn('gbDeviceId', source)
            registration.assert_matching(dict(source, id=5, pulling=False), source)

    def test_conflict_is_not_overwritten(self):
        expected = registration.source_spec(2)
        for key, value in [('srcUrl', 'different'), ('relatesMediaServerId', 'different'), ('enable', False)]:
            with self.assertRaises(registration.BatchError):
                registration.assert_matching(dict(expected, **{key: value}), expected)


if __name__ == '__main__':
    unittest.main()
