"""Build the small local VSIX from an explicit allowlist, without a registry."""
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
source = root / 'extension'
pkg = json.loads((source / 'package.json').read_text(encoding='utf8'))
out = root / 'output' / 'vscode'
out.mkdir(parents=True, exist_ok=True)
vsix = out / f"{pkg['name']}-{pkg['version']}.vsix"
manifest = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="{pkg['name']}" Version="{pkg['version']}" Publisher="{pkg['publisher']}"/>
    <DisplayName>{pkg['displayName']}</DisplayName>
    <Description xml:space="preserve">{pkg['description']}</Description>
    <Categories>Visualization,Other</Categories>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{pkg['engines']['vscode']}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
    </Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
  </Assets>
</PackageManifest>"""
types = """<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json"/>
  <Default Extension="cjs" ContentType="application/javascript"/>
  <Default Extension="md" ContentType="text/markdown"/>
  <Default Extension="vsixmanifest" ContentType="text/xml"/>
</Types>"""
files = {'[Content_Types].xml': types.encode(), 'extension.vsixmanifest': manifest.encode()}
for name in ['package.json', 'README.md', 'model.cjs', 'extension.cjs']:
    files['extension/' + name] = (source / name).read_bytes()
with ZipFile(vsix, 'w') as archive:
    for name, content in files.items():
        archive.writestr(ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)), content, compress_type=ZIP_DEFLATED)
print(vsix)
