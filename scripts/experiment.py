"""Offline removal experiments for reviewed, checksum-pinned project profiles."""
import argparse, base64, difflib, hashlib, json, os, shutil, signal, subprocess, sys, tempfile, threading
from pathlib import Path
from prepare import ROOT, TOOLS, CACHE, NODE, NPM

FIXTURE = ROOT / "storefront"
PROFILES = json.loads((ROOT / "scripts/profiles.json").read_text())
NPM_CMD = ["/node/bin/node", "/npm/bin/npm-cli.js"]
# Observe the reviewed entry point only. Ignore nested installs with the same name.
OBSERVER = "data:text/javascript;base64," + base64.b64encode(rb"""
import { registerHooks } from 'node:module';
const names = new Set();
registerHooks({load(url, context, next) {
  const result = next(url, context);
  const match = /^file:\/\/\/app\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(url);
  if (match && !url.slice(match[0].length).includes('node_modules/')) names.add(match[1]);
  return result;
}});
process.on('exit', code => {
  if (!code) console.log('\nUNHEX_LOAD=' + JSON.stringify([...names].sort()));
});
""").decode("ascii")
FLAGS = ["--offline", "--no-audit", "--no-fund", "--ignore-scripts"]
FILES = ("package.json", "package-lock.json", "tsconfig.json", "expected.json", "vitest.config.ts")

def snapshot(root=FIXTURE):
    if root.is_symlink() or (root / "src").is_symlink() or root.resolve() != root:
        raise ValueError("Project links are unsupported")
    paths = [root / name for name in FILES] + sorted((root / "src").rglob("*"))
    if any(p.is_symlink() or not (p.is_file() or p.is_dir()) for p in paths):
        raise ValueError("Symlinks are unsupported")
    return {str(p.relative_to(root)): p.read_bytes() for p in paths if p.is_file()}

def digest(files):
    return hashlib.sha256(json.dumps({k:hashlib.sha256(v).hexdigest()
        for k,v in files.items()},sort_keys=True).encode()).hexdigest()

def sandbox(work, cmd, timeout=120):
    if os.geteuid() == 0:
        raise RuntimeError("Run as a normal Ubuntu user")
    # Each invocation has private PID, mount, IPC and network namespaces.
    args = ["/usr/bin/bwrap","--unshare-all","--die-with-parent","--new-session",
        "--cap-drop","ALL","--clearenv","--ro-bind","/usr","/usr",
        "--symlink","usr/bin","/bin","--symlink","usr/lib","/lib",
        "--symlink","usr/lib64","/lib64","--proc","/proc","--dev","/dev",
        "--tmpfs","/tmp","--dir","/tmp/home",
        "--ro-bind",str(TOOLS/"node"),"/node","--ro-bind",str(TOOLS/"npm"),"/npm",
        "--bind",str(work),"/app","--bind",str(work.parent/"cache"),"/cache",
        "--chdir","/app"]
    env = {"PATH":"/node/bin:/usr/bin","HOME":"/tmp/home","CI":"true","NO_COLOR":"1",
        "npm_config_cache":"/cache","npm_config_offline":"true","npm_config_update_notifier":"false",
        "NODE_OPTIONS":"--max-old-space-size=768","UV_THREADPOOL_SIZE":"2","RAYON_NUM_THREADS":"2"}
    for key,value in env.items():
        args.extend(["--setenv",key,value])
    args += ["/usr/bin/prlimit","--cpu=90","--nofile=1024","--fsize=268435456",
             "--core=0","--",*cmd]
    return subprocess.run(args, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=timeout,
                          env={"PATH":"/usr/bin:/bin"},cwd=work)

def required(work,cmd):
    result = sandbox(work,cmd)
    if result.returncode:
        raise RuntimeError(cmd[0]+" "+str(cmd[1:])+" failed: "+(result.stderr+result.stdout)[-1500:])
    return result.stdout.strip()

def check(work, target, remove, profile="storefront"):
    commands = PROFILES[profile]
    report = dict(removed=False, install="unavailable", build="blocked", tests="blocked",
                  resolved=None, checks=dict(install="unavailable", compile="blocked",
                  load="blocked", tests="blocked"))
    checks = report["checks"]
    phase = "install"
    try:
        if remove:
            required(work,NPM_CMD+["uninstall",target,"--package-lock-only",*FLAGS])
            for name in ("package.json","package-lock.json"):
                manifest = json.loads((work/name).read_text())
                if name == "package-lock.json":
                    manifest = manifest["packages"][""]
                if target in manifest.get("dependencies",{}):
                    raise RuntimeError("Direct dependency still declared")
            report["removed"] = True
        required(work,NPM_CMD+commands["install"]+FLAGS)
        report["install"] = checks["install"] = "passed"
        phase = "resolution"
        probe = """try {console.log(require.resolve(process.argv[1]))}
        catch(e){if(e.code!=='MODULE_NOT_FOUND') throw e; console.log('absent')}"""
        location = required(work,["node","-e",probe,target])
        report.update(resolved=location!="absent",resolution=location,
            lockSha256=hashlib.sha256((work/"package-lock.json").read_bytes()).hexdigest())
        for phase,cmd in [("compile",commands["build"]),("load",commands["load"])]:
            if phase == "load":
                cmd = [cmd[0], "--import", OBSERVER, *cmd[1:]]
            result = sandbox(work,cmd)
            if result.returncode:
                checks[phase] = "failed"
                report.update(build="failed",phase=phase,diagnostic=(result.stderr+result.stdout).strip())
                return report
            checks[phase] = "passed"
            if phase == "load":
                for line in result.stdout.splitlines():
                    if line.startswith("UNHEX_LOAD="):
                        report["loadedPackages"] = json.loads(line.split("=",1)[1])
        report["build"] = "passed"
        phase = "tests"
        result = sandbox(work,commands["test"])
        if result.returncode not in (0,1) or not result.stdout.strip():
            raise RuntimeError(result.stderr[-500:] or "No test report")
        data = json.loads(result.stdout)
        tests = {}
        for suite in data["testResults"]:
            file = suite["name"].removeprefix("/app/")
            if not suite["assertionResults"]:
                raise ValueError("Empty or blocked test suite: "+file)
            for t in suite["assertionResults"]:
                key = file+" :: "+t["fullName"].strip()
                if key in tests:
                    raise ValueError("Duplicate test ID: "+key)
                tests[key] = t["status"]
        report.update(testExit=result.returncode, tests=tests)
        failed = list(tests.values()).count("failed")
        if (not tests or any(v not in ("passed","failed") for v in tests.values())
            or data.get("numRuntimeErrorTestSuites") or data.get("numTotalTests") != len(tests)
            or data.get("numFailedTests") != failed or bool(result.returncode) != bool(failed)):
            raise ValueError("Skipped, incomplete or inconsistent test results")
        checks["tests"] = "failed" if failed else "passed"
    except (subprocess.TimeoutExpired, RuntimeError, ValueError, KeyError, OSError, TypeError) as exc:
        timeout = isinstance(exc,subprocess.TimeoutExpired)
        status = "failed" if phase == "install" and not timeout else "unavailable"
        checks[phase] = status
        if phase == "install":
            report["install"] = status
        if phase in ("compile","load"):
            report["build"] = status
        if phase == "tests" and not isinstance(report["tests"],dict):
            report["tests"] = status
        report.update(issue="timeout" if timeout else "installation failure" if phase=="install" else "check unavailable",
                      phase=phase, detail=str(exc)[-600:])
    return report

def reviewed(profile):
    if profile not in PROFILES or Path(profile).name != profile or profile in (".",".."):
        raise ValueError("Unknown simulation profile")
    original = snapshot(ROOT / profile)
    normalized = {key:value.replace(b"\r\n",b"\n") for key,value in original.items()}
    if digest(normalized) != PROFILES[profile]["sha256"]:
        raise ValueError("Project differs from the reviewed snapshot. Simulation disabled.")
    return original

def experiment(target, fault=None, patch=None, profile="storefront"):
    original = reviewed(profile)
    if target not in PROFILES[profile]["targets"] or target not in json.loads(original["package.json"])["dependencies"]:
        raise ValueError("Target is not approved for this profile")
    if patch is not None and profile != "storefront":
        raise ValueError("Patches are only supported on storefront")
    if not NODE.exists() or not NPM.exists() or not (CACHE/"_cacache").exists():
        raise RuntimeError("Run npm.cmd run prepare:linux first")
    try:
        with tempfile.TemporaryDirectory(prefix="unhex-",dir="/tmp") as tmp:
            base = Path(tmp)
            for side in ("baseline","candidate"):
                work = base/side/"project"
                for name,content in original.items():
                    (work/name).parent.mkdir(parents=True,exist_ok=True)
                    (work/name).write_bytes(content)
                shutil.copytree(CACHE/"_cacache",work.parent/"cache"/"_cacache")
            if fault:
                fault(work)
                raise AssertionError("Expected a fault")
            before = check(base/"baseline"/"project",target,False,profile)
            candidate = base/"candidate"/"project"
            diff = ""
            if patch is not None:
                if target != "lodash" or original["src/cart.ts"] != patch["before"].encode():
                    raise ValueError("Patch does not match the storefront snapshot")
                (candidate/"src/cart.ts").write_bytes(patch["after"].encode())
            after = check(candidate,target,True,profile)
            if patch is not None:
                for name in ("src/cart.ts","package.json","package-lock.json"):
                    old = original[name].decode().replace("\r\n","\n")
                    new = (candidate/name).read_text()
                    for line in difflib.unified_diff(old.splitlines(True),new.splitlines(True),
                        "a/storefront/"+name,"b/storefront/"+name,lineterm="\n"):
                        diff += line if line.endswith("\n") else line + "\n\\ No newline at end of file\n"
    finally:
        if snapshot(ROOT / profile) != original:
            raise RuntimeError("Original fixture changed")
    if base.exists():
        raise RuntimeError("Temporary directory still exists")
    expected = json.loads(original["expected.json"])
    ids = {PROFILES[profile]["suite"]+" :: "+name:status for name,status in expected["tests"].items()}
    mismatch = before["tests"] != ids or before.get("testExit") != expected["testExit"]
    return {"baselineMismatch":mismatch,"target":target,"profile":profile,"cleanupVerified":True,
            "snapshotSha256":digest(original),"originalUnchanged":True,
            "baseline":before,"candidate":after, **({"diff":diff} if patch is not None else {})}

if __name__ == "__main__":
    from comparison import repeat
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("--profile",choices=PROFILES,default="storefront")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--patch",action="store_true")
    mode.add_argument("--watch",action="store_true")
    args = parser.parse_args()
    patch = json.load(sys.stdin) if args.patch else None
    if args.watch:
        # The API holds the input pipe open. EOF or a byte requests clean cancellation.
        def monitor():
            os.read(0,1)
            os.kill(os.getpid(),signal.SIGINT)
        threading.Thread(target=monitor,daemon=True).start()
    signal.signal(signal.SIGALRM,signal.default_int_handler)
    signal.alarm(900)
    try:
        print(json.dumps(repeat(lambda: experiment(args.target,patch=patch,profile=args.profile)),indent=2))
    except KeyboardInterrupt:
        print(json.dumps({"error":"Simulation cancelled or timed out."}))
        sys.exit(1)
    except (ValueError, RuntimeError, OSError) as exc:
        print(json.dumps({"error":str(exc)[:500]}))
        sys.exit(1)
