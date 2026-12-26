"""Controlled execution cases. Only reviewed storefront bytes enter the sandbox."""
import json, sys
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import experiment as runner
from comparison import repeat

def run_case(name):
    original = runner.reviewed("storefront")
    files = original.copy()
    if name == "compiler":
        config = json.loads(files["tsconfig.json"])
        config["compilerOptions"]["resolveJsonModule"] = True
        files["tsconfig.json"] = json.dumps(config).encode()
        files["src/probe.ts"] = b"export type Metadata = typeof import('is-number/package.json');\n"
    else:
        key = "src/storefront.test.ts"
        files[key] = files[key].replace(b"expect(account('Jo'))",b"expect(process.env.TRIAL_FAULT ? 'fault' : account('Jo'))")
        assert original[key] != files[key]
    rounds = []
    sandbox = runner.sandbox
    def controlled(work,cmd,timeout=120):
        if (name=="flaky" and len(rounds)==1 and work.parent.name=="candidate" and cmd == runner.PROFILES["storefront"]["test"]):
            cmd = ["env","TRIAL_FAULT=1",*cmd]
        return sandbox(work,cmd,timeout)
    def pair():
        result = runner.experiment("is-number")
        rounds.append(result)
        return result
    with patch.object(runner,"reviewed",return_value=files),patch.object(runner,"snapshot",return_value=files),patch.object(runner,"sandbox",controlled):
        report = repeat(pair)
    assert runner.snapshot()==original
    return {"scenario":name,"comparison":report["comparison"],"consistent":report["consistent"],
            "attempts":len(rounds),"pairs":rounds}

if __name__=="__main__":
    print(json.dumps(run_case(sys.argv[1]),indent=2))
