"""Download only static inputs from the three immutable, reviewed GitHub revisions."""
import io, json, sys, urllib.request, zipfile
from pathlib import Path
pins = json.loads(Path('benchmark/labels.json').read_text())
def fetch(tmp):
    for name,pin in pins.items():
        rev = pin['revision']
        url = f'https://codeload.github.com/actions/{name}/zip/{rev}'
        with urllib.request.urlopen(url,timeout=90) as response:
            archive = zipfile.ZipFile(io.BytesIO(response.read()))
        if archive.comment.decode() != rev:
            raise ValueError('Revision mismatch')
        root = Path(tmp,name).resolve()
        for member in archive.namelist():
            path = member.partition('/')[2]
            if path in ('package.json','package-lock.json','tsconfig.json') or (path.startswith('src/') and path.endswith('.ts')):
                dest = (root/path).resolve()
                if root not in dest.parents:
                    raise ValueError('Unexpected archive path')
                dest.parent.mkdir(exist_ok=True,parents=True)
                dest.write_bytes(archive.read(member))
        (root/'REVISION').write_text(rev)
if __name__ == '__main__':
    fetch(sys.argv[1])
