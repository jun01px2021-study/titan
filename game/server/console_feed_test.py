#!/usr/bin/env python3
"""console-feed.py: what it sends, what it leaves out, and when (titantf/titan#1748).

    python3 game/server/console_feed_test.py
"""
import importlib.util, json, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("console_feed", os.path.join(HERE, "console-feed.py"))
cf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cf)


def texts(batch):
    return [line["s"] for line in batch["lines"]]


class FeedTest(unittest.TestCase):
    def test_lines_go_out_together_in_order(self):
        f = cf.Feed()
        f.add("one\n", 1000, 0.0)
        f.add("   ", 1001, 0.0)
        f.add("two", 1002, 0.0)
        batch = f.take(0.0)
        self.assertEqual(batch["lines"], [{"s": "one", "t": 1000}, {"s": "two", "t": 1002}])
        self.assertEqual(batch["dropped"], 0)

    def test_it_waits_as_long_as_the_api_asks(self):
        f = cf.Feed()
        f.add("one", 0, 0.0)
        f.take(0.0)
        f.sent(5000, 0.0)
        f.add("two", 0, 1.0)
        self.assertIsNone(f.take(4.9))
        self.assertEqual(texts(f.take(5.0)), ["two"])

    def test_many_lines_do_not_wait_but_never_more_than_one_post_a_second(self):
        f = cf.Feed()
        f.add("one", 0, 0.0)
        f.take(0.0)
        f.sent(5000, 0.0)
        for n in range(cf.FULL):
            f.add(f"line {n}", 0, 0.5)
        self.assertIsNone(f.take(0.9))
        self.assertEqual(len(f.take(1.0)["lines"]), cf.FULL)

    def test_too_many_lines_are_left_out_and_counted(self):
        f = cf.Feed()
        for n in range(1000):
            f.add(f"spam {n}", 0, 0.0)
        batch = f.take(0.0)
        self.assertEqual(len(batch["lines"]), cf.BATCH)
        self.assertEqual(batch["dropped"], 1000 - int(cf.BURST))
        f.sent(1500, 0.0)
        f.add("later", 0, 2.0)
        batch = f.take(2.0)
        self.assertEqual((texts(batch), batch["dropped"]), (["later"], 0))

    def test_while_the_api_is_away_the_oldest_lines_go_first(self):
        f = cf.Feed()
        for n in range(cf.WAITING + 10):
            f.add(f"line {n}", 0, float(n))
        self.assertEqual(len(f.lines), cf.WAITING)
        self.assertEqual(f.dropped, 10)
        self.assertEqual(f.lines[0]["s"], "line 10")

    def test_the_same_batch_is_sent_again_later_each_time(self):
        f = cf.Feed()
        f.add("one", 0, 0.0)
        first = f.take(0.0)
        f.failed(0.0)
        f.add("two", 0, 1.0)
        self.assertIsNone(f.take(1.9))
        self.assertIs(f.take(2.0), first)
        f.failed(2.0)
        self.assertIsNone(f.take(5.9))
        self.assertIs(f.take(6.0), first)
        f.sent(1500, 6.0)
        self.assertEqual(texts(f.take(7.5)), ["two"])

    def test_a_long_outage_never_waits_more_than_a_minute(self):
        f = cf.Feed()
        for _ in range(2000):
            f.failed(0.0)
        self.assertEqual(f.next_at, cf.PAUSE_MAX)

    def test_a_refused_batch_does_not_block_the_next(self):
        f = cf.Feed()
        f.add("bad", 0, 0.0)
        f.take(0.0)
        f.failed(0.0, refused=True)
        f.add("good", 0, 1.0)
        batch = f.take(2.0)
        self.assertEqual((texts(batch), batch["dropped"]), (["good"], 1))

    def test_a_quiet_server_says_that_the_feed_works(self):
        f = cf.Feed()
        self.assertEqual(f.take(0.0)["lines"], [])
        f.sent(5000, 0.0)
        self.assertIsNone(f.take(14.9))
        self.assertEqual(f.take(15.0)["lines"], [])

    def test_a_batch_fits_the_body_limit(self):
        f = cf.Feed()
        for _ in range(100):
            f.add("\u00e9" * 1000, 0, 0.0)
        batch = f.take(0.0)
        self.assertLess(len(json.dumps(batch)), 60_000)
        self.assertGreater(len(f.lines), 0)

    def test_own_secrets_never_leave(self):
        with tempfile.TemporaryDirectory() as folder:
            for name, text in (("rcon", "hunter2-hunter2\n"), ("keys", "KEY=\"abc123def\"\nx=on\n"), ("join", "")):
                with open(os.path.join(folder, name), "w") as file:
                    file.write(text)
            f = cf.Feed(cf.own_secrets(folder))
        f.add("rcon_password is hunter2-hunter2, key abc123def, on", 0, 0.0)
        self.assertEqual(texts(f.take(0.0)), ["rcon_password is [removed], key [removed], on"])
        self.assertEqual(cf.own_secrets(os.path.join(HERE, "no-such-folder")), [])

    def test_a_secret_at_the_cut_is_removed_whole(self):
        f = cf.Feed(["hunter2-hunter2"])
        f.add("x" * (cf.LINE_MAX - 4) + "hunter2-hunter2", 0, 0.0)
        self.assertNotIn("hunt", texts(f.take(0.0))[0])

    def test_long_lines_are_cut_as_the_api_counts(self):
        self.assertEqual(len(cf.cut("x" * 5000)), cf.LINE_MAX)
        self.assertEqual(len(cf.cut("\U0001f600" * 5000)), cf.LINE_MAX // 2)

    def test_journal_entries(self):
        self.assertEqual(cf.entry(b'{"__REALTIME_TIMESTAMP":"1766500000123456","MESSAGE":"hi"}'), ("hi", 1766500000123))
        self.assertEqual(cf.entry(b'{"__REALTIME_TIMESTAMP":"1766500000123456","MESSAGE":[104,105]}'),
                         ("hi", 1766500000123))
        for raw in (b"", b"not json", b"[]", b'{"MESSAGE":null,"__REALTIME_TIMESTAMP":"1"}', b'{"MESSAGE":"x"}'):
            self.assertIsNone(cf.entry(raw))

    def test_half_a_line_waits_for_its_end(self):
        lines = cf.Lines()
        self.assertEqual(lines.feed(b"a\nb"), [b"a"])
        self.assertEqual(lines.feed(b"c\n"), [b"bc"])


if __name__ == "__main__":
    unittest.main()
