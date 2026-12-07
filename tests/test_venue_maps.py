"""scripts/build_venue_maps.py: OpenStreetMap ways become the attendee page's small street map."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_venue_maps as M  # noqa: E402

BOX = M.BOXES["london"]


def way(tags, points):
    return {"type": "way", "tags": tags, "geometry": [{"lon": lon, "lat": lat} for lon, lat in points]}


class VenueMapTests(unittest.TestCase):
    def test_keeps_streets_rail_water_and_the_stadium_and_drops_clutter(self):
        data = {"elements": [
            way({"highway": "primary", "name": "Empire Way"}, [(-0.2850, 51.5588), (-0.28331, 51.56041), (-0.2816, 51.5620)]),
            way({"highway": "pedestrian", "name": "Olympic Way"}, [(-0.2796, 51.5575), (-0.2795, 51.5630)]),
            way({"highway": "footway", "footway": "sidewalk"}, [(-0.2800, 51.5570), (-0.2790, 51.5600)]),
            way({"highway": "footway"}, [(-0.2800, 51.5570), (-0.2790, 51.5600)]),
            way({"highway": "service", "service": "parking_aisle"}, [(-0.2800, 51.5570), (-0.2790, 51.5600)]),
            way({"railway": "rail"}, [(-0.2990, 51.5546), (-0.2710, 51.5550)]),
            way({"railway": "rail", "service": "siding"}, [(-0.2990, 51.5546), (-0.2710, 51.5550)]),
            way({"leisure": "stadium", "name": "Wembley Stadium"}, [(-0.2810, 51.5552), (-0.2780, 51.5552), (-0.2780, 51.5568), (-0.2810, 51.5552)]),
            way({"building": "yes", "name": "Stadium Retail Park"}, [(-0.2812, 51.5614), (-0.2800, 51.5614), (-0.2800, 51.5610)]),
            way({"building": "hotel", "name": "Premier Inn London Wembley Stadium"}, [(-0.2830, 51.5590), (-0.2825, 51.5590), (-0.2825, 51.5594)]),
            way({"highway": "residential", "name": "Tiny Mews"}, [(-0.2900, 51.5500), (-0.2901, 51.5500)]),
            way({"highway": "primary", "name": "Far Road"}, [(-0.2000, 51.6000), (-0.1990, 51.6010)]),
        ]}
        lines = M.lines_for(data, BOX)
        kinds = [(kind, name) for kind, name, _ in lines]
        self.assertIn(("major", "Empire Way"), kinds)
        self.assertIn(("path", "Olympic Way"), kinds)
        self.assertIn(("venue", "Wembley Stadium"), kinds)
        self.assertEqual(sum(1 for kind, _ in kinds if kind == "rail"), 1, "sidings are left out")
        self.assertEqual(sum(1 for kind, _ in kinds if kind == "path"), 1, "pavements and unnamed paths are left out")
        self.assertNotIn(("venue", "Stadium Retail Park"), kinds)
        self.assertNotIn(("venue", "Premier Inn London Wembley Stadium"), kinds, "a hotel named after the stadium is not it")
        self.assertNotIn(("street", "Tiny Mews"), kinds, "a few metres of road is noise")
        self.assertNotIn(("major", "Far Road"), kinds, "outside the box")
        self.assertEqual(kinds[0][0], "venue", "areas are drawn under the roads")
        empire = next(path for kind, name, path in lines if name == "Empire Way")
        self.assertEqual(len(empire), 2, "a nearly straight road keeps its two ends")

    def test_writes_a_script_the_page_and_node_can_load(self):
        with tempfile.TemporaryDirectory() as folder:
            path, size = M.write("london", [["major", "Empire Way", [[-0.285, 51.5588], [-0.2816, 51.562]]]], BOX, Path(folder))
            text = path.read_text()
            self.assertIn('CityTripMaps["london"]=', text)
            self.assertIn("OpenStreetMap contributors", text)
            body = text.split('CityTripMaps["london"]=', 1)[1].split(";\n", 1)[0]
            self.assertEqual(json.loads(body)["box"], list(BOX))
            self.assertEqual(path.name, "trip-map-london.js")

    def test_overpass_query_asks_for_the_box_south_west_north_east(self):
        query = M.query(BOX)
        self.assertIn("(51.5485,-0.3005,51.5665,-0.2715)", query)
        self.assertIn('way["railway"~"^(rail|subway|light_rail)$"]', query)

    def test_map_api_answers_read_like_overpass_ones(self):
        # The fallback when Overpass is busy: OpenStreetMap Map API XML in tiles, ways kept once.
        xml = (b'<osm version="0.6"><node id="1" lat="51.556" lon="-0.285"/><node id="2" lat="51.557" lon="-0.283"/>'
               b'<node id="3" lat="51.558" lon="-0.281"/><way id="9"><nd ref="1"/><nd ref="2"/><nd ref="3"/>'
               b'<tag k="highway" v="primary"/><tag k="name" v="Empire Way"/></way>'
               b'<way id="10"><nd ref="1"/><nd ref="2"/><tag k="highway" v="service"/></way></osm>')
        data = M.from_osm_xml([xml, xml])
        self.assertEqual(len(data["elements"]), 1)
        self.assertEqual(data["elements"][0]["geometry"][0], {"lat": 51.556, "lon": -0.285})
        lines = M.lines_for(data, BOX)
        self.assertEqual(lines[0][:2], ["major", "Empire Way"])


if __name__ == "__main__":
    unittest.main()
