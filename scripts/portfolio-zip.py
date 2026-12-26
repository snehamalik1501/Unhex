"""Bundle a reviewed local Git snapshot and the verified offline artifacts."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import subprocess
import sys

def git(*args):
    return subprocess.check_output(['git', *args])

def sha(data):
    return hashlib.sha256(data).hexdigest()

root = Path.cwd()
version = json.loads(Path('package.json').read_text(encoding='utf8'))['version']
commit = git('rev-parse', '--verify', sys.argv[1] + '^{commit}').decode().strip()
files = git('ls-tree', '-r', '--name-only', '-z', commit).decode('utf8').strip('\0').split('\0')
files.extend(['viewer/dist/Unhex.html','viewer/dist/Unhex-Demo.html',
              f'output/release/unhex-{version}.tgz'])
manifest = Path('evidence/week24/SHA256SUMS.txt').read_text().splitlines()
checks = dict(line.split('  ', 1)[::-1] for line in manifest)
for name, digest in checks.items():
    assert name in files and sha(Path(name).read_bytes()) == digest, name
destination = root / 'output/release' / f'Unhex-{version}.zip'
with ZipFile(destination, 'w', compression=ZIP_DEFLATED, compresslevel=7) as archive:
    for name in sorted(files):
        file = Path(name)
        assert file.is_file() and not file.is_symlink() and root in file.resolve().parents
        assert not set(file.parts).intersection({'.git','.idea','node_modules','.env','.unhex','tmp'})
        archive.write(file, 'Unhex/'+name)
    archive.writestr('Unhex/REVISION.txt', commit+'\n')
with ZipFile(destination) as archive:
    assert archive.testzip() is None
    for name in files:
        assert sha(archive.read('Unhex/'+name)) == sha(Path(name).read_bytes()), name
    assert len(archive.namelist()) == len(files)+1
destination.with_suffix('.zip.sha256').write_text(sha(destination.read_bytes())+'  '+destination.name+'\n')
print('Verified', len(files)+1, 'files in', destination.name)
