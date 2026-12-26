"""Run both allowlisted profiles offline. Faults apply to disposable candidates only."""
import json, sys
from unittest.mock import patch
import experiment as runner
from comparison import compare, repeat

def case(profile, target, fault=None):
    original = runner.snapshot(runner.ROOT / profile)
    locations = set()
    injected = []
    sandbox = runner.sandbox
    commands = runner.PROFILES[profile]

    def controlled(work, cmd, timeout=120):
        locations.add(work.parents[1])
        if work.parent.name == "candidate":
            if fault == "timeout" and cmd == commands["build"]:
                injected.append(fault)
                return sandbox(work, ["sleep", "10"], timeout=0.25)
            if fault == "installation failure" and cmd[:3] == runner.NPM_CMD + ["ci"]:
                injected.append(fault)
                return sandbox(work, cmd + ["--cache=/tmp/empty-cache"], timeout)
        return sandbox(work, cmd, timeout)

    def pair():
        result = runner.experiment(target, profile=profile)
        assert not result["baselineMismatch"], result["baseline"]
        assert result["originalUnchanged"] and result["cleanupVerified"]
        assert runner.snapshot(runner.ROOT / profile) == original
        assert locations and all(not folder.exists() for folder in locations)
        return result

    with patch.object(runner, "sandbox", controlled):
        if fault:
            result = pair()
            assert injected == [fault]
            candidate = result["candidate"]
            assert candidate["issue"] == fault, candidate
            if fault == "installation failure":
                assert "ENOTCACHED" in candidate["detail"], candidate["detail"]
            assert candidate["checks"]["tests"] == "blocked"
            summary = compare(result)
            assert summary["verdict"] == "inconclusive", summary
        else:
            result = repeat(pair)
            assert result["consistent"] and result["attempts"] == 2
            assert result["candidate"]["resolved"] is False
            assert result["candidate"]["removed"]
            summary = result["comparison"]
            used = target == commands["targets"][0]
            assert summary["verdict"] == ("new failures" if used else "no new failures"), summary
            if used:
                assert any(target in error and "ERR_MODULE_NOT_FOUND" in error for error in summary["newFailures"])
            assert len(summary["preExistingFailures"]) == (1 if profile == "storefront" else 0)
    print("PASS",profile,target,fault or "removal",summary["verdict"],file=sys.stderr,flush=True)
    return dict(profile=profile,target=target,fault=fault,pairs=len(locations),
        snapshotSha256=runner.digest(original),originalUnchanged=True,cleanupVerified=True,
        baseline=result["baseline"]["checks"],candidate=result["candidate"]["checks"],comparison=summary)

def main():
    records = []
    for profile, commands in runner.PROFILES.items():
        changed = runner.reviewed(profile)
        changed["package.json"] += b" "
        with patch.object(runner, "snapshot", return_value=changed):
            try:
                runner.reviewed(profile)
            except ValueError as err:
                assert "reviewed snapshot" in str(err)
            else:
                raise AssertionError("Accepted changed bytes")
        used, unused = commands["targets"]
        for target, fault in [(unused,"installation failure"),(used,"timeout"),(used,None),(unused,None)]:
            records.append(case(profile,target,fault))
    print(json.dumps(records,indent=2))

if __name__ == "__main__":
    main()
