"""Offline phrasing checks. Run with python3 tests/test_kokoro.py."""
from pathlib import Path
import runpy
import unittest

voice = runpy.run_path(str(Path(__file__).parents[1] / "src-tauri/src/voice/kokoro.py"))
sentences = voice["sentences"]
phrasing = voice["phrasing"]


class KokoroTests(unittest.TestCase):
    def test_keep_titles_and_decimals(self):
        self.assertEqual(list(sentences("Dr. Lee paid 3.14. Really?\nYes!")),
                         ["Dr. Lee paid 3.14.", "Really?", "Yes!"])

    def test_long_lines_split_at_clauses_and_keep_all_words(self):
        text = "word " * 22 + "here, " + "more " * 25 + "end."
        parts = list(sentences(text))
        self.assertTrue(parts[0].endswith("here,"))
        self.assertEqual(" ".join(parts), text)
        self.assertEqual(list(map(len, sentences("x" * 412))), [200, 200, 12])

    def test_pause_follows_quoted_questions_and_respects_speed_limits(self):
        self.assertGreater(phrasing("“Yes?”", 180)[1], phrasing("Yes.", 180)[1])
        self.assertLess(phrasing("Yes…", 180)[0], phrasing("Yes!", 180)[0])
        self.assertEqual(phrasing("Yes!", 260)[0], 260 / 180)
        self.assertEqual(phrasing("Yes?", 100)[0], 100 / 180)
        self.assertEqual(phrasing("a partial phrase", 180), (1.0, 0))

    def test_fill_only_the_missing_silence(self):
        try:
            import numpy as np
        except ImportError:
            self.skipTest("NumPy required for synthesis check")
        from types import SimpleNamespace
        signal = np.sin(np.arange(2400) * 0.1) / 2
        silent_end = np.pad(signal, (0, 3600))
        model = SimpleNamespace(generate=lambda text, sid, speed: SimpleNamespace(
            sample_rate=24000, samples=signal if text == "Go!" else silent_end))
        first, second = voice["render"]("Go! Wait?", "Emma", 180, model)
        self.assertGreater(len(first[1]), len(signal) + 1800)
        self.assertEqual(len(second[1]), len(silent_end))
        self.assertTrue(np.all(first[1][-1700:] == 0))


if __name__ == "__main__":
    unittest.main()
