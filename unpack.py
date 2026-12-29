"""Extract a Warranted backup to a new local directory."""
import base64
import json
from pathlib import Path
import sys

if len(sys.argv) != 2:
    raise SystemExit('Usage: python unpack.py Warranted-records.json')
source = Path(sys.argv[1])
data = json.loads(source.read_text(encoding='utf-8'))
out = source.with_suffix('.extracted')
out.mkdir(mode=0o700)
types = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'}
for n,doc in enumerate(data['documents'],1):
    binary = base64.b64decode(doc.pop('file').split(',',1)[1],validate=True)
    target = out / f"document-{n}.{types[doc['mime_type']]}"
    target.write_bytes(binary)
    doc['local_file'] = target.name
(out/'records.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf-8')
print('Extracted to',out)
