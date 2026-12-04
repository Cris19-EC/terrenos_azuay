"""Genera la copia pública de datos. Uso: python scripts/preparar_base.py archivo.xlsx."""

import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
XML = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
HEADERS = [
    "ID", "Nombre", "Metraje", "Valor", "Rural - Urbano", "Alcantarillado",
    "Servicios Basicos", "Plano - Irregular", "Parroquia", "Valor por m2", "URL",
]


def text_value(node):
    return "".join(t.text or "" for t in node.findall(".//x:t", XML))


def cell_value(cell, shared):
    kind = cell.get("t")
    if kind == "inlineStr":
        return text_value(cell)
    value = cell.findtext("x:v", default="", namespaces=XML)
    if kind == "s":
        return shared[int(value)]
    if value and kind in (None, "n"):
        return float(value) if any(c in value.lower() for c in ".e") else int(value)
    return value or None


def read_excel(path):
    with ZipFile(path) as book:
        workbook = ET.fromstring(book.read("xl/workbook.xml"))
        sheets = workbook.findall(".//x:sheet", XML)
        sheet = next((item for item in sheets if item.get("name") == "Datos_Limpios"), None)
        if sheet is None:
            raise ValueError("No se encontró la hoja Datos_Limpios")
        links = ET.fromstring(book.read("xl/_rels/workbook.xml.rels"))
        link = next(item for item in links if item.get("Id") == sheet.get(REL))
        target = link.attrib["Target"]
        worksheet = ET.fromstring(book.read(target.lstrip("/") if target.startswith("/") else f"xl/{target}"))
        shared = []
        if "xl/sharedStrings.xml" in book.namelist():
            shared = [text_value(s) for s in ET.fromstring(book.read("xl/sharedStrings.xml"))]
        columns = "ABCDEFGHIJK"
        rows = []
        for row in worksheet.findall(".//x:sheetData/x:row", XML):
            cells = {
                "".join(c for c in cell.attrib["r"] if c.isalpha()): cell_value(cell, shared)
                for cell in row.findall("x:c", XML)
            }
            values = [cells.get(column) for column in columns]
            rows.append(values)
    if not rows or rows[0] != HEADERS:
        raise ValueError("Los encabezados de la hoja no coinciden con las 11 columnas de la base original")
    return rows[0], [row for row in rows[1:] if any(value is not None for value in row)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("excel", type=Path)
    args = parser.parse_args()
    headers, rows = read_excel(args.excel)
    name_column = headers.index("Nombre")
    for row in rows:
        row[name_column] = None
    output = ROOT / "public" / "data" / "terrenos.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    snapshot = {
        "name": args.excel.name,
        "sheet": "Datos_Limpios",
        "sha256Origen": hashlib.sha256(args.excel.read_bytes()).hexdigest(),
        "rows": [headers, *rows],
    }
    output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(f"{len(rows)} registros guardados en {output.relative_to(ROOT)}. Columna Nombre anonimizada.")


if __name__ == "__main__":
    main()
