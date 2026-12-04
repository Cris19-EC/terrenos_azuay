"""Simplifica las capas públicas para la app: python scripts/preparar_mapa.py cuenca.geojson santa-isabel.geojson azuay.geojson."""

import argparse
import json
import math
import unicodedata
from pathlib import Path


DESTINATION = Path(__file__).resolve().parents[1] / "public" / "data" / "geografia.json"
NAMES = {
    "EL BATAN": "El Batán", "EL VALLE": "El Valle", "RICAURTE": "Ricaurte",
    "SAN JOAQUIN": "San Joaquín", "TARQUI": "Tarqui", "TURI": "Turi",
}


def key(text):
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c)).strip().upper()


def distance_sq(point, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    length = dx ** 2 + dy ** 2
    ratio = min(1, max(0, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / length)) if length else 0
    return (point[0] - start[0] - dx * ratio) ** 2 + (point[1] - start[1] - dy * ratio) ** 2


def simplify_ring(ring, tolerance):
    keep = {0, len(ring) - 1}
    work = [(0, len(ring) - 1)]
    while work:
        start, end = work.pop()
        furthest, distance = None, tolerance ** 2
        for index in range(start + 1, end):
            candidate = distance_sq(ring[index], ring[start], ring[end])
            if candidate > distance:
                furthest, distance = index, candidate
        if furthest is not None:
            keep.add(furthest)
            work.extend([(start, furthest), (furthest, end)])
    result = [ring[index] for index in sorted(keep)]
    return result if len(result) >= 4 else ring


def simplify(geometry, tolerance):
    shape = geometry["type"]
    if shape not in ("Polygon", "MultiPolygon"):
        raise ValueError(f"Tipo inesperado {shape}")
    rings = geometry["coordinates"]
    polygons = [rings] if shape == "Polygon" else rings
    result = [[simplify_ring(ring, tolerance) for ring in polygon] for polygon in polygons]
    return {"type": shape, "coordinates": result[0] if shape == "Polygon" else result}


def feature(source, properties, tolerance):
    if not source["geometry"]:
        raise ValueError(f"Geometría vacía: {properties}")
    return {"type": "Feature", "properties": properties, "geometry": simplify(source["geometry"], tolerance)}


def features(path):
    doc = json.loads(path.read_text(encoding="utf-8-sig"))
    if doc.get("type") != "FeatureCollection" or not doc.get("features"):
        raise ValueError(f"El archivo no es una capa GeoJSON: {path}")
    return doc["features"]


def collection(rows):
    return {"type": "FeatureCollection", "features": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cuenca", type=Path)
    parser.add_argument("santa_isabel", type=Path)
    parser.add_argument("azuay", type=Path)
    args = parser.parse_args()
    study, context = [], []
    for row in features(args.cuenca):
        name = row["properties"]["DPA_DESP_1"].strip()
        parish = NAMES.get(key(name))
        prop = {"name": parish or name.title(), "canton": "Cuenca", "source": "cuenca"}
        if parish:
            study.append(feature(row, prop, 0.00007))
        else:
            context.append(feature(row, prop, 0.00018))
    for row in features(args.santa_isabel):
        parish = row["properties"]["DPA_PARROQ"] == "010850"
        prop = {
            "name": "Santa Isabel" if parish else row["properties"]["DPA_DESPAR"].title(),
            "canton": "Santa Isabel", "source": "azuay",
        }
        (study if parish else context).append(feature(row, prop, 0.00009 if parish else 0.00019))
    if sorted(item["properties"]["name"] for item in study) != sorted([*NAMES.values(), "Santa Isabel"]):
        raise ValueError("La capa no coincide con las siete parroquias esperadas")
    province = [
        feature(row, {"name": "Azuay", "source": "azuay"}, 0.0013)
        for row in features(args.azuay) if row["properties"]["DPA_PROVIN"] == "01"
    ]
    if len(province) != 1:
        raise ValueError("Se esperaba un polígono provincial de Azuay")
    DESTINATION.parent.mkdir(parents=True, exist_ok=True)
    DESTINATION.write_text(json.dumps({
        "parishes": collection(study), "context": collection(context), "province": collection(province),
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(study)} parroquias y {len(context)} polígonos de contexto. {DESTINATION.stat().st_size / math.pow(1024, 1):.0f} KB.")


if __name__ == "__main__":
    main()
