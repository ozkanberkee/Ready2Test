"""projects.yaml'ı şemaya göre doğrular.

Kullanım: python projects-dogrula.py <hub>/projects.yaml
Gerekenler: PyYAML ve jsonschema (pip install pyyaml jsonschema). Yoksa skill aynı kontrolleri elle yapar.
Çıkış kodu: 0 geçerli, 1 geçersiz, 2 kullanım/ortam hatası.
"""
import json
import pathlib
import sys

# Windows konsolu (cp1252) ✓ gibi karakterlerde çökmesin.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

try:
    import jsonschema
    import yaml
except ImportError as e:  # pragma: no cover
    print(f"Eksik paket: {e.name} — pip install pyyaml jsonschema", file=sys.stderr)
    sys.exit(2)

if len(sys.argv) != 2:
    print(__doc__, file=sys.stderr)
    sys.exit(2)

sema = json.loads((pathlib.Path(__file__).parent.parent / "schemas" / "projects.schema.json").read_text(encoding="utf-8"))
veri = yaml.safe_load(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))

hatalar = sorted(jsonschema.Draft202012Validator(sema).iter_errors(veri), key=lambda h: list(h.absolute_path))
for h in hatalar:
    yol = "/".join(str(p) for p in h.absolute_path) or "(kök)"
    print(f"✗ {yol}: {h.message}")
print("✓ projects.yaml geçerli" if not hatalar else f"\n{len(hatalar)} hata")
sys.exit(1 if hatalar else 0)
