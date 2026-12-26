"""Prepare pinned Linux tools and a dedicated, credential-free npm cache."""
import base64, hashlib, json, os, pathlib, subprocess, tarfile, tempfile, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = Path.home() / ".cache" / "unhex" / "node24.18.0-npm11.16.0"
previous = TOOLS.parents[1] / "depsurgeon" / TOOLS.name
if not TOOLS.exists() and previous.exists():
    TOOLS = previous
CACHE = TOOLS / "cache"
NODE = TOOLS / "node" / "bin" / "node"
NPM = TOOLS / "npm" / "bin" / "npm-cli.js"

def install(name, version, folder):
    if (TOOLS / folder).exists():
        return
    url = "https://registry.npmjs.org/" + name + "/" + version
    with urllib.request.urlopen(url, timeout=60) as response:
        dist = json.load(response)["dist"]
    assert dist["tarball"].startswith("https://registry.npmjs.org/")
    with tempfile.TemporaryDirectory(dir=TOOLS) as tmp:
        archive = Path(tmp) / "tool.tgz"
        urllib.request.urlretrieve(dist["tarball"], archive)
        digest = base64.b64encode(hashlib.sha512(archive.read_bytes()).digest()).decode()
        if dist["integrity"] != "sha512-" + digest:
            raise ValueError("Tool checksum mismatch")
        with tarfile.open(archive) as tar:
            tar.extractall(tmp, filter="data")
        (Path(tmp) / "package").rename(TOOLS / folder)

def prepare():
    CACHE.mkdir(parents=True, exist_ok=True)
    install("node-linux-x64", "24.18.0", "node")
    install("npm", "11.16.0", "npm")
    from experiment import reviewed, PROFILES
    for profile in PROFILES:
        populate(reviewed(profile))

def populate(files):
    with tempfile.TemporaryDirectory() as tmp:
        for filename in ("package.json", "package-lock.json"):
            (Path(tmp) / filename).write_bytes(files[filename])
        lock = json.loads((Path(tmp) / "package-lock.json").read_text())
        for key, pkg in lock["packages"].items():
            if key and (not pkg.get("resolved","").startswith("https://registry.npmjs.org/") or not pkg.get("integrity")):
                raise ValueError("Expected integrity-pinned npm registry packages")
        subprocess.run([NODE,NPM,"ci","--ignore-scripts","--no-audit","--no-fund","--cache",CACHE],
            cwd=tmp, env={"PATH":str(NODE.parent)+":/usr/bin","HOME":tmp}, check=True, timeout=300)

if __name__ == "__main__":
    prepare()
