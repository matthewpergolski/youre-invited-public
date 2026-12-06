"""A dish's picture: one of the drawings the page has, picked from the dish's present name, or by the host."""

from .models import Dish

COVERED = "covered dish"
# The drawings, by name, each with the words that pick it. The first that fits a dish's name wins, so
# "sweet potato" stands before "potato". A name that no word fits gets the covered dish.
WORDS = (
    ("turkey", ("turkey",)),
    ("cranberries", ("cranberr",)),
    ("sweet potatoes", ("sweet potato", "yam")),
    ("mashed potatoes", ("potato",)),
    ("green bean casserole", ("bean", "casserole")),
    ("corn", ("corn",)),
    ("salad", ("salad",)),
    ("rolls", ("roll", "bread", "biscuit")),
    ("pumpkin pie", ("pie",)),
    ("dessert", ("dessert", "cake", "cookie", "brownie")),
    ("appetizer", ("appetizer", "cheese", "relish", "dip")),
    ("drinks", ("drink", "wine", "beer", "cider", "juice", "soda")),
)
NAMES = (*(name for name, _words in WORDS), COVERED)


def from_name(label: str) -> str:
    """The drawing that the words of a dish's name pick. A dish that is renamed gets another."""
    said = label.casefold()
    return next((name for name, words in WORDS if any(word in said for word in words)), COVERED)


def of(dish: Dish) -> str:
    """The dish's picture: the host's pick when there is one, else the one its name picks."""
    return dish.drawing if dish.drawing in NAMES else from_name(dish.label)
