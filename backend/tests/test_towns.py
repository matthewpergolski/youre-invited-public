"""The towns a host picks the flight's place from: the US Census list of places, searched by their names."""

from django.test import SimpleTestCase

from events import towns


class TownSearchTest(SimpleTestCase):
    def names(self, typed):
        return [town.says for town in towns.search(typed)]

    def test_three_letters_list_up_to_eight_towns_with_their_state(self):
        self.assertEqual(self.names("Wa"), [])
        found = towns.search("Wau")
        self.assertEqual(len(found), 8)
        self.assertTrue(all(town.says.startswith("Wau") for town in found), found)
        # The larger town of a name comes first: the one a host most likely means.
        self.assertEqual(self.names("Wausau")[:2], ["Wausau, Wisconsin", "Wausau, Florida"])

    def test_a_town_of_one_name_in_two_states_is_said_with_each_state(self):
        found = self.names("springfield")
        self.assertIn("Springfield, Illinois", found)
        self.assertIn("Springfield, Missouri", found)
        # A comma and the start of a state picks among them.
        self.assertEqual(self.names("Springfield, Ill"), ["Springfield, Illinois"])

    def test_the_kind_of_place_is_not_part_of_its_name(self):
        self.assertEqual(self.names("Decatur")[0], "Decatur, Alabama")
        self.assertEqual(self.names("Carson City")[:1], ["Carson City, Nevada"])
        self.assertEqual(self.names("Indianapolis"), ["Indianapolis, Indiana"])

    def test_a_name_with_an_accent_is_found_without_it(self):
        self.assertIn("Cañon City, Colorado", self.names("canon city"))
        self.assertIn("Cañon City, Colorado", self.names("Cañon"))

    def test_a_town_is_its_name_and_its_centre_rounded_to_2_decimals(self):
        wausau = towns.search("Wausau, Wis")[0]
        self.assertEqual((wausau.town, wausau.says, wausau.lat, wausau.lon), ("5584475", "Wausau, Wisconsin", 44.96, -89.65))
        self.assertEqual(towns.find("5584475"), wausau)
        self.assertIsNone(towns.find("0000000"))
        self.assertIsNone(towns.find("Wausau"))

    def test_decatur_keeps_the_point_its_built_in_pictures_were_made_from(self):
        decatur = towns.find(towns.BUILT_IN)
        self.assertEqual((decatur.says, decatur.lat, decatur.lon), ("Decatur, Alabama", 34.57, -86.99))
        self.assertEqual(towns.search("Decatur, Al")[0], decatur)
