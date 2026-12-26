"""Compare stable observations, excluding stack traces and temporary paths."""
import re


def diagnostics(text):
    clean = re.sub(r"\x1b\[[0-9;]*m", "", text).replace("\\", "/")
    rows = set()
    for line in clean.splitlines():
        line = re.sub(r"^.*?/(?:app/|project/|(?=src/|dist/))", "", line.strip())
        if re.search(r"\bTS\d+:",line):
            rows.add(" ".join(line.split()))
    if rows:
        return sorted(rows)
    return [line.strip().replace("/app/","") for line in clean.splitlines()
            if re.match(r"^\w*Error(?: \[.*?\])?:",line.strip())]


def compare(pair):
    base, candidate = pair["baseline"], pair["candidate"]
    issues = []
    def failures(side, run):
        found = set()
        checks = run["checks"]
        if "issue" in run:
            issues.append(side+" "+run["phase"]+": "+run["issue"])
        if checks["install"] != "passed":
            if "issue" not in run:
                issues.append(side+": installation did not complete")
            return found
        for step in ("compile","load"):
            if checks[step] == "failed":
                lines = diagnostics(run.get("diagnostic",""))
                if not lines:
                    issues.append(side+": no recognizable "+step+" diagnostic")
                found.update(step+": "+line for line in lines)
            elif checks[step] != "passed":
                issues.append(side+": "+step+" "+checks[step])
        tests = run["tests"]
        if isinstance(tests,dict):
            found.update("test: "+k for k,v in tests.items() if v=="failed")
        if checks["tests"] not in ("passed","failed") or not isinstance(tests,dict) or not tests:
            issues.append(side+": tests "+checks["tests"])
        return found
    old = failures("baseline",base)
    current = failures("candidate",candidate)
    if base.get("resolved") is not True:
        issues.append("Package resolution was not confirmed before removal")
    if candidate.get("resolved") is True:
        issues.append("Package still resolves after removal, possibly through another dependency")
    elif candidate.get("resolved") is None:
        issues.append("Package resolution after removal is unknown")
    if not candidate.get("removed"):
        issues.append("Direct dependency removal was not confirmed")
    if isinstance(base["tests"],dict) and isinstance(candidate["tests"],dict):
        for key in sorted(base["tests"].keys() ^ candidate["tests"].keys()):
            issues.append("Test coverage changed: "+key)
    if pair.get("baselineMismatch"):
        issues.append("Baseline differs from the expected "+pair.get("profile","project")+" results")
    new = sorted(current-old)
    # A blocked downstream suite limits coverage but does not erase a confirmed load error.
    decisive = (candidate["checks"]["load"]=="failed" or candidate["checks"]["compile"]=="failed")
    incomplete = [i for i in issues if not (decisive and i in ("candidate: tests blocked","candidate: load blocked"))]
    verdict = "inconclusive" if incomplete else "new failures" if new else "no new failures"
    return dict(verdict=verdict, preExistingFailures=sorted(old),newFailures=new,
                repeatedFailures=sorted(current & old), limitations=issues)


def signature(pair):
    return (pair["snapshotSha256"],pair.get("diff"),compare(pair), *[
        (r["checks"],r["tests"],r.get("resolved"),r.get("testExit"),r.get("issue"),r.get("loadedPackages"))
        for r in (pair["baseline"],pair["candidate"])])


def repeat(run):
    first = run()
    second = run()
    summary = compare(first)
    consistent = signature(first)==signature(second)
    if not consistent:
        third = run()
        summary.update(verdict="inconclusive", observations=[compare(p) for p in (first,second,third)])
        summary["limitations"].append("Runs disagreed. A third clean pair was run. First-run findings are provisional.")
    return dict(**first, comparison=summary, attempts=2 if consistent else 3, consistent=consistent)
