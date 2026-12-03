"""Validates projects.yaml against its schema.

Usage: python validate-projects.py <hub>/projects.yaml
Needs: PyYAML and jsonschema (pip install pyyaml jsonschema). Without them the skill does the same checks by hand.
Exit code: 0 valid, 1 invalid, 2 usage/environment error.
"""
import json
import pathlib
import sys

# Do not crash on characters such as ✓ in a Windows console (cp1252).
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

try:
    import jsonschema
    import yaml
except ImportError as e:  # pragma: no cover
    print(f"Missing package: {e.name} — pip install pyyaml jsonschema", file=sys.stderr)
    sys.exit(2)

if len(sys.argv) != 2:
    print(__doc__, file=sys.stderr)
    sys.exit(2)

schema = json.loads((pathlib.Path(__file__).parent.parent / "schemas" / "projects.schema.json").read_text(encoding="utf-8"))
data = yaml.safe_load(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))

errors = sorted(jsonschema.Draft202012Validator(schema).iter_errors(data), key=lambda e: list(e.absolute_path))
for e in errors:
    path = "/".join(str(p) for p in e.absolute_path) or "(root)"
    print(f"✗ {path}: {e.message}")
print("✓ projects.yaml is valid" if not errors else f"\n{len(errors)} errors")
sys.exit(1 if errors else 0)
