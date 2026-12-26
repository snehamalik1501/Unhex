"""Exercise the real sandbox, including two abnormal exits after writes."""
import json, os, subprocess
from experiment import snapshot, digest, sandbox, experiment, required

original = snapshot()
locations = []
os.environ["UNHEX_CANARY"] = "must-stay-outside"

def fail(work):
    locations.append(work.parents[1])
    probe = """set -e
    test "$(id -u)" -ne 0
    test -z "$UNHEX_CANARY"
    test ! -e /var/run/docker.sock
    test ! -e /mnt/c
    test ! -d /home || test -z "$(ls -A /home)"
    test ! -e /proc/1/root/mnt/c
    test "$(ulimit -t)" = 90
    test "$(ulimit -n)" = 1024
    test "$(wc -l < /proc/net/route)" -le 1
    echo isolated"""
    assert required(work,["sh","-c",probe]) == "isolated"
    required(work,["sh","-c","echo bad > package-lock.json; echo bad > src/cart.ts; exit 42"])

def timeout(work):
    locations.append(work.parents[1])
    required(work,["sh","-c","echo bad > package-lock.json; echo bad > src/cart.ts"])
    sandbox(work,["sleep","30"],timeout=0.5)

try:
    experiment("lodash",fail)
except RuntimeError as err:
    if "exit 42" not in str(err):
        raise
else:
    raise AssertionError("Expected failure")
assert original == snapshot() and not locations[-1].exists()
try:
    experiment("is-number",timeout)
except subprocess.TimeoutExpired:
    pass
else:
    raise AssertionError("Expected timeout")
assert original == snapshot() and not locations[-1].exists()
print(json.dumps(dict(snapshotSha256=digest(original), failureCleanup=True, timeoutCleanup=True,
    originalUnchanged=True, nonRoot=True, noHostCanary=True, noDockerSocket=True,
    noNetworkRoute=True, limitsChecked=True),indent=2))
