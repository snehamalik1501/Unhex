import copy
import json
import subprocess
import unittest
from unittest.mock import patch
from comparison import compare, diagnostics, repeat
from experiment import check, FIXTURE


def pair():
    run = dict(checks=dict(install="passed",compile="passed",load="passed",tests="failed"),
               tests={"a.ts :: old":"failed","b.ts :: old":"passed"}, resolved=True,testExit=1)
    candidate = copy.deepcopy(run)
    candidate.update(removed=True,resolved=False)
    return dict(baseline=run,candidate=candidate,snapshotSha256="same")


class ComparisonTests(unittest.TestCase):
    def test_failure_ids(self):
        p = pair()
        self.assertEqual(compare(p)["newFailures"],[])
        p["candidate"]["tests"]["b.ts :: old"] = "failed"
        self.assertEqual(compare(p)["newFailures"],["test: b.ts :: old"])

    def test_compiler_errors(self):
        p = pair()
        for side,path in (("baseline","C:\\temp\\project\\src\\x.ts"),("candidate","/app/src/x.ts")):
            p[side]["checks"].update(compile="failed",load="blocked",tests="blocked")
            p[side].update(tests="blocked",diagnostic=path+"(2,4): error TS2307:  missing")
        self.assertEqual(compare(p)["newFailures"],[])
        p["candidate"]["diagnostic"] += "\n/app/src/y.ts(8,3): error TS2304: unknown"
        self.assertEqual(compare(p)["newFailures"],["compile: src/y.ts(8,3): error TS2304: unknown"])

    def test_missing_test(self):
        p = pair()
        del p["candidate"]["tests"]["a.ts :: old"]
        self.assertEqual(compare(p)["verdict"],"inconclusive")

    def test_still_resolves(self):
        p = pair()
        p["candidate"]["resolved"] = True
        self.assertEqual(compare(p)["verdict"],"inconclusive")

    def test_failed_install_and_timeout(self):
        for err,reason in [(RuntimeError("npm ci failed"),"installation failure"),
                           (subprocess.TimeoutExpired("npm",1),"timeout")]:
            with patch("experiment.required",side_effect=err):
                p = pair()
                p["candidate"] = check(FIXTURE,"lodash",False)
                self.assertEqual(p["candidate"]["issue"],reason)
                self.assertEqual(p["candidate"]["checks"]["tests"],"blocked")
                self.assertEqual(compare(p)["verdict"],"inconclusive")

    def test_skipped_suite(self):
        for rows in ([],[dict(fullName="test",status="pending")]):
            result = subprocess.CompletedProcess([],0,json.dumps(dict(testResults=[
                dict(name="/app/src/a.ts",assertionResults=rows)],numTotalTests=len(rows),numFailedTests=0)))
            with patch("experiment.required",return_value="absent"),patch("experiment.sandbox",return_value=result):
                p = pair()
                p["candidate"] = check(FIXTURE,"lodash",False)
                self.assertEqual(p["candidate"]["checks"]["tests"],"unavailable")
                self.assertEqual(compare(p)["verdict"],"inconclusive")

    def test_load_trace_disagreement(self):
        changed = pair()
        changed["baseline"]["loadedPackages"] = ["lodash"]
        runs = iter([pair(),changed,pair()])
        report = repeat(lambda: next(runs))
        self.assertFalse(report["consistent"])
        self.assertEqual(report["comparison"]["verdict"],"inconclusive")

    def test_disagreement(self):
        changed = pair()
        changed["candidate"]["tests"]["b.ts :: old"] = "failed"
        runs = iter([pair(),changed,pair()])
        report = repeat(lambda: next(runs))
        self.assertEqual(report["attempts"],3)
        self.assertEqual(report["comparison"]["verdict"],"inconclusive")
        self.assertEqual(repeat(pair)["attempts"],2)


if __name__ == "__main__":
    unittest.main()
