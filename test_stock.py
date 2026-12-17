"""Run with python3 test_stock.py. No network or live database is used."""

import json
import re
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent
SOURCE = (ROOT / "sales.ts").read_text(encoding="utf-8")
PRODUCTS = json.loads((ROOT / "products.json").read_text(encoding="utf-8"))
INITIAL = {p["id"]: p["initial"] for p in PRODUCTS}


def extract(pattern):
    found = re.search(pattern, SOURCE, re.S)
    if not found:
        raise RuntimeError("Update the SQL extractor to match sales.ts")
    return found.group(1)


# Exercise the application's statements, including idempotent acknowledgement.
SUBMIT = extract(r"const submitSQL\s*=\s*`([^`]+)`")
ACK = extract(r"const ack\s*=\s*db.prepare\('([^']+)'\)")
READ = extract(r"const read\s*=\s*db.prepare\(`([^`]+)`\)").replace(
    "${columns}", extract(r'const columns\s*=\s*"([^"]+)"')
)
A, B, ADMIN = (uuid4().hex for _ in range(3))


def order(device=A, sku="A14-S", mode="live", *, ref=None, key=None):
    return (key or uuid4().hex, mode, sku, "sale" if ref is None else "undo",
            "收銀台 " + device[:4], device, ref, INITIAL[sku], int(device == ADMIN))


class TestStock(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = str(Path(temp.name) / "market.sqlite")
        self.db = self.connect()
        self.addCleanup(self.db.close)
        self.db.execute("PRAGMA journal_mode=WAL")
        for migration in sorted(ROOT.glob("schema.sql")):
            self.db.executescript(migration.read_text(encoding="utf-8"))

    def connect(self):
        conn = sqlite3.connect(self.path, timeout=20)
        conn.row_factory = sqlite3.Row
        return conn

    def read(self, device=A, mode="live", after=0):
        return self.db.execute(READ, (device, mode, after)).fetchall()

    def send(self, op, conn=None):
        conn = conn or self.db
        key, mode, sku, kind, _, device, ref, *_ = op
        with conn:
            conn.execute(SUBMIT, op)
            row = conn.execute(ACK, (key, device, sku, mode, kind, ref)).fetchone()
            return row["seq"] if row else None

    def race(self, ops):
        # Independent connections are created on their own threads. All reach
        # the barrier before any can compete for the first write transaction.
        ready = threading.Barrier(len(ops), timeout=20)

        def worker(op):
            with closing(self.connect()) as conn:
                ready.wait()
                return self.send(op, conn)

        with ThreadPoolExecutor(max_workers=len(ops)) as pool:
            return list(pool.map(worker, ops))

    def test_last_unit(self):
        self.send(order())
        self.send(order())
        contenders = [order(uuid4().hex) for _ in range(16)]
        self.assertEqual(sum(bool(x) for x in self.race(contenders)), 1)
        self.assertIsNone(self.send(order(ADMIN)))
        self.assertEqual([r["remaining"] for r in self.read()], [2, 1, 0])

    def test_retry_and_conflicting_ids(self):
        sale = order()
        replies = self.race([sale] * 12)
        self.assertTrue(replies[0])
        self.assertEqual(len(set(replies)), 1)
        for forged in [order(B, key=sale[0]), order(sku="A14-C", key=sale[0]),
                       order(mode="practice", key=sale[0]), order(ref=sale[0], key=sale[0])]:
            self.assertIsNone(self.send(forged))
        self.assertEqual(len(self.read()), 1)
        self.assertEqual(self.read()[0]["remaining"], 2)
        self.assertFalse(self.read(mode="practice"))

    def test_undo_permissions_and_boundaries(self):
        sale = order()
        self.send(sale)
        self.send(order(mode="practice"))
        self.send(order(sku="A14-C"))
        self.assertIsNone(self.send(order(B, ref=sale[0])))
        self.assertIsNone(self.send(order(ADMIN, ref=uuid4().hex)))
        self.assertIsNone(self.send(order(ADMIN, mode="practice", ref=sale[0])))
        self.assertIsNone(self.send(order(ADMIN, sku="A14-C", ref=sale[0])))
        reversed_by_admin = order(ADMIN, ref=sale[0])
        self.assertTrue(self.send(reversed_by_admin))
        self.assertEqual(self.read()[-1]["remaining"], 3)
        self.send(order())
        self.assertIsNone(self.send(order(ref=reversed_by_admin[0])))
        self.assertIsNone(self.send(order(ref=sale[0])))
        self.assertEqual(self.read()[-1]["remaining"], 2)

    def test_racing_reversals_and_resale(self):
        sale = order()
        seq = self.send(sale)
        self.send(order())
        self.send(order())
        requests = [order(A if i % 2 else ADMIN, ref=sale[0]) for i in range(12)]
        results = self.race(requests)
        self.assertEqual(sum(bool(v) for v in results), 1)
        winner = next(i for i, v in enumerate(results) if v)
        self.assertEqual(self.send(requests[winner]), results[winner])
        self.assertEqual(self.send(sale), seq)  # A stale retry cannot resurrect the sale.
        self.assertTrue(self.send(order(B)))
        self.assertIsNone(self.send(order()))
        self.assertIsNone(self.send(order(ref=sale[0])))
        self.assertEqual([r["remaining"] for r in self.read()], [2, 1, 0, 1, 0])

    def test_two_modes_and_two_variants(self):
        ops = [order(uuid4().hex, sku=sku, mode=mode)
               for sku in ("A14-S", "A14-C") for mode in ("practice", "live")
               for _ in range(6)]
        self.assertEqual(sum(bool(v) for v in self.race(ops)), 16)
        for mode in ("live", "practice"):
            for sku in ("A14-S", "A14-C"):
                balances = [r["remaining"] for r in self.read(mode=mode) if r["sku"] == sku]
                self.assertEqual(balances, list(reversed(range(INITIAL[sku]))))

    def test_incremental_feed(self):
        sale = order()
        cursor = self.send(sale)
        self.send(order(B, mode="practice"))
        self.send(sale)  # A duplicate may leave a sequence gap.
        self.send(order(B))
        latest = self.send(order(ADMIN, ref=sale[0]))
        self.assertEqual([r["mine"] for r in self.read(A)], [1, 0, 0])
        delta = self.read(B, after=cursor)
        self.assertEqual([r["mine"] for r in delta], [1, 0])
        self.assertEqual([r["remaining"] for r in delta], [1, 2])
        self.assertEqual(delta[-1]["ref"], sale[0])
        self.assertTrue(all(r["at"] > 1_600_000_000_000 for r in delta))
        self.assertEqual(delta[-1]["seq"], latest)
        self.assertFalse(self.read(after=latest))

    def test_catalogue_capacity(self):
        self.assertEqual(len(INITIAL), len(PRODUCTS))
        with self.db:
            for sku, units in INITIAL.items():
                self.assertGreater(units, 0)
                for _ in range(units):
                    self.assertEqual(self.db.execute(SUBMIT, order(sku=sku)).rowcount, 1)
                self.assertEqual(self.db.execute(SUBMIT, order(sku=sku)).rowcount, 0)
        rows = self.read()
        self.assertEqual(len(rows), sum(INITIAL.values()))
        self.assertEqual(sum(r["remaining"] == 0 for r in rows), len(INITIAL))
        self.assertTrue(all(r["remaining"] >= 0 for r in rows))


if __name__ == "__main__":
    unittest.main(verbosity=2)
