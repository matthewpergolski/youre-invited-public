import datetime

from django.core.exceptions import ValidationError
from django.db import models

from . import towns, zones


class EventQuerySet(models.QuerySet):
    """The rows of `Event.is_hidden`, in a query."""

    def shown(self):
        return self.filter(hidden_at__isnull=True)

    def hidden(self):
        return self.filter(hidden_at__isnull=False)


class Event(models.Model):
    """One occasion that people are invited to, with a date and a place line. (GLOSSARY.md)"""

    name = models.CharField(max_length=120)
    starts_at = models.DateTimeField()
    # The zone the event's time is said in: an IANA name, such as America/Chicago.
    time_zone = models.CharField(max_length=60, default="America/Chicago")
    # The invitation's look: its colours, what falls, who crosses the page, and the small mascots. The event's
    # words, picture, and menu are the host's in every theme. (frontend/src/themes/)
    theme = models.CharField(max_length=30, default="thanksgiving", db_default="thanksgiving")
    # The food at the event: what the table is called. With no food, guests are not asked what they bring
    # (`questions.is_asked`). The look does not set it. The database holds the default too, for code from before.
    DINNER = "dinner"
    NO_FOOD = "none"
    MEALS = ((DINNER, "Dinner"), ("lunch", "Lunch"), ("brunch", "Brunch"), ("snacks", "Snacks"), (NO_FOOD, "No food"))
    meal = models.CharField(max_length=10, choices=MEALS, default=DINNER, db_default=DINNER)
    # Whom the event is for (GLOSSARY.md, Gathering): the words a guest reads, and, for one person, no question of how
    # many are coming or who (`questions.is_asked`). The look does not set it. The database holds the default too.
    FAMILIES = "families"
    FRIENDS = "friends"
    ONE = "one"
    GATHERINGS = ((FAMILIES, "Families"), (FRIENDS, "Friends"), (ONE, "Just one person"))
    gathering = models.CharField(max_length=10, choices=GATHERINGS, default=FAMILIES, db_default=FAMILIES)
    # Where it is, in words for a guest. Never a street address: the host gives that out directly.
    place_line = models.CharField(max_length=200)
    # The town the opening flight lands on, from the census list (`towns.py`): its number, its name with its state,
    # and its centre point. A town, never a street or a house. The database holds Decatur too, for code from before.
    town = models.CharField(max_length=7, default=towns.BUILT_IN, db_default=towns.BUILT_IN)
    town_says = models.CharField(max_length=100, default="Decatur, Alabama", db_default="Decatur, Alabama")
    town_lat = models.FloatField(default=towns.BUILT_IN_POINT[0], db_default=towns.BUILT_IN_POINT[0])
    town_lon = models.FloatField(default=towns.BUILT_IN_POINT[1], db_default=towns.BUILT_IN_POINT[1])
    host_name = models.CharField(max_length=120)
    # The host's own household, by its name: the dinner table says what "the Alder family" brings.
    host_household = models.CharField(max_length=60)
    # How many people the host's own household is. Empty until the host sets it: the people at the table are
    # then the guests alone, and host mode says so.
    host_headcount = models.PositiveSmallIntegerField(null=True, blank=True)
    # The host's switch "Email me when a family replies". The database holds the default too, for code from before it.
    email_replies = models.BooleanField(default=False, db_default=False)
    # How many emails went for this invitation in the hour that started at `mail_hour`, in the day that started at
    # `mail_day`, and of those, how many feedback emails in the day that started at `feedback_day`. Anyone with the
    # guest link can save a reply or send a note, so the site sends only so many (`mail_limits.LIMITS`).
    mail_hour = models.DateTimeField(null=True, blank=True)
    mail_count = models.PositiveSmallIntegerField(default=0, db_default=0)
    mail_day = models.DateTimeField(null=True, blank=True)
    mail_day_count = models.PositiveSmallIntegerField(default=0, db_default=0)
    feedback_day = models.DateTimeField(null=True, blank=True)
    feedback_day_count = models.PositiveSmallIntegerField(default=0, db_default=0)
    reply_by = models.DateField()
    # The invitation stops opening after this day.
    last_day = models.DateField()
    # The secret on this event's guest link (`/?k=`). None until it is set: a fixture and a second row can
    # load with no code. One code names one event. A blank is saved as None. Not the site setting of the same
    # words (`tools/site_settings.py`).
    guest_code = models.CharField(max_length=200, null=True, blank=True, unique=True)
    # The host has set the dates, or said to keep them. A new invitation starts with made-up dates and its guest link
    # stays locked until then (`invites.share_hold`). The database holds the default too: a row from before is set.
    dates_set = models.BooleanField(default=True, db_default=True)
    # The secret on this event's own host link (`/?host=`): host mode of this event alone. None until the admin first
    # shares it; a new one closes the old link. Not the site's host setting, which opens every event.
    host_code = models.CharField(max_length=200, null=True, blank=True, unique=True)
    # The host of this event's own address for the email about a reply (`host_email.py`). Nothing but the confirm
    # email goes there until its owner confirms it: then `reply_to_confirmed` holds when. `reply_to_code` is the
    # confirm code's hash, with the moment it was made; never the code. All three are empty when there is no address.
    reply_to = models.CharField(max_length=254, null=True, blank=True)
    reply_to_confirmed = models.DateTimeField(null=True, blank=True)
    reply_to_code = models.CharField(max_length=90, null=True, blank=True, unique=True)
    # When the confirm emails of the last day went: at most three seconds, oldest first, with a space between. It is
    # the limit on them (`host_email.CONFIRM_LIMITS`). A stop or a change keeps it, so that a leaked host link cannot
    # start its limit again.
    reply_to_asked = models.CharField(max_length=40, null=True, blank=True)
    # When the admin hid it (GLOSSARY.md, Hidden): only the admin sees it, until it comes back. None: it is shown.
    hidden_at = models.DateTimeField(null=True, blank=True)

    objects = EventQuerySet.as_manager()

    def __str__(self) -> str:
        return self.name

    @property
    def is_hidden(self) -> bool:
        """The one rule of a hidden invitation: no link, cookie, or route opens it, and only the admin's list shows it."""
        return self.hidden_at is not None

    def clean(self):
        if self.time_zone and not zones.known(self.time_zone):
            raise ValidationError({"time_zone": "This is not the name of a time zone. An example of one: America/Chicago."})

    def still_on(self, now: datetime.datetime) -> bool:
        """True through this event's own last day, in its zone. A bad zone name counts as UTC."""
        return self.last_day >= now.astimezone(zones.of(self.time_zone)).date()

    def save(self, *args, **kwargs):
        """A new event starts with the six built-in questions, in their starting words.

        A blank guest or host code is saved as none, so an empty string is not a second empty value.
        """
        if not self.guest_code:
            self.guest_code = None
        if not self.host_code:
            self.host_code = None
        new = self._state.adding
        super().save(*args, **kwargs)
        if new:
            Question.objects.bulk_create(
                Question(event=self, key=key, words=words, required=required, place=place) for place, (key, words, required) in enumerate(BUILT_IN)
            )


class EventPicture(models.Model):
    """The host's own picture for an event, behind the card. An event with none shows the built-in picture.

    It is a row of its own, so that reading an event does not read its picture. (`picture.py` has the rules.)"""

    event = models.OneToOneField(Event, on_delete=models.CASCADE, primary_key=True, related_name="own_picture")
    # A JPEG of the pixels alone, as `picture.keep` made it.
    picture = models.BinaryField()
    # What the page asks for it by: the start of the picture's own hash.
    mark = models.CharField(max_length=12)
    width = models.PositiveSmallIntegerField()
    height = models.PositiveSmallIntegerField()
    changed_at = models.DateTimeField(auto_now=True)
    # How the picture is framed behind the card, on a phone and on a computer (`picture.FRAMING`): where it sits
    # across the room it has to move, from 0 to 1 each way, and how many times larger than the size that just fills
    # the screen. The middle is the look from before. The database holds the defaults too, for code from before.
    phone_x = models.FloatField(default=0.5, db_default=0.5)
    phone_y = models.FloatField(default=0.5, db_default=0.5)
    phone_zoom = models.FloatField(default=1.0, db_default=1.0)
    computer_x = models.FloatField(default=0.5, db_default=0.5)
    computer_y = models.FloatField(default=0.5, db_default=0.5)
    computer_zoom = models.FloatField(default=1.0, db_default=1.0)

    def __str__(self) -> str:
        return f"{self.event}: {self.width}x{self.height}"


class TownPicture(models.Model):
    """One ground picture of the flight: a town, from one height, in one size. They are kept by town, not by
    event: two events with one town share them. (`townmap.py` makes them.)"""

    town = models.CharField(max_length=7)
    size = models.CharField(max_length=1)
    level = models.PositiveSmallIntegerField()
    # A JPEG, joined from the map tiles of NASA (far out) and the USGS (close up).
    picture = models.BinaryField()

    class Meta:
        constraints = (models.UniqueConstraint(fields=("town", "size", "level"), name="one_picture_for_a_town_size_and_level"),)

    def __str__(self) -> str:
        return f"{self.town} {self.size} {self.level}"


class Dish(models.Model):
    """One thing to eat or drink that a household, or the host, brings. The dishes of an event are its menu. (GLOSSARY.md)

    "Other" is not a row: every menu ends with it, and a household types what it is.
    """

    THANKSGIVING = "thanksgiving"
    CHRISTMAS = "christmas"
    ANY = "any"
    # The second word of each pair is the heading a host reads.
    GROUPS = (
        (THANKSGIVING, "Thanksgiving"),
        (CHRISTMAS, "Christmas"),
        (ANY, "Any occasion"),
    )

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="dishes")
    # Stays the same when the dish is renamed, so a rename keeps every reply.
    key = models.CharField(max_length=60)
    label = models.CharField(max_length=40)
    # More than one household may bring it. Any other dish goes to the first household that picks it.
    shared = models.BooleanField(default=False)
    # The host brings it. A guest is not offered a dish that only the host brings.
    host = models.BooleanField(default=False)
    # The picture the host picked for it, by its name (`drawings.NAMES`). Empty: the picture follows the dish's name.
    # The database holds the default too: code from before this column adds a dish with no value for it.
    drawing = models.CharField(max_length=30, blank=True, default="", db_default="")
    # Guests see a dish that is on the menu. Off the menu, the row stays and the host still sees it.
    # The database holds the default too: an insert that omits the column still stores a legal value.
    on_menu = models.BooleanField(default=True, db_default=True)
    # The dishes of one group sit together, in this order of blocks. (GLOSSARY.md)
    group = models.CharField(max_length=12, choices=GROUPS, default=ANY, db_default=ANY)
    place = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ("place", "id")
        constraints = (models.UniqueConstraint(fields=("event", "key"), name="one_dish_for_a_key"),)

    def __str__(self) -> str:
        return self.label


# The questions every invitation starts with: the key, the starting words, and whether an answer is needed.
# What each one's answer is (a yes or no, a name, a number, names, dishes, a note) is fixed by its key.
BUILT_IN = (
    ("coming", "Can you make it?", True),
    ("household", "Last name", True),
    ("headcount", "How many people, including you?", True),
    ("names", "Who's coming?", True),
    ("dishes", "What is your family bringing?", True),
    ("food_note", "Allergies, or anything the cook should know?", False),
)
BUILT_IN_KEYS = tuple(key for key, _words, _required in BUILT_IN)


class Question(models.Model):
    """One thing the reply form asks, built in or added by the host. (GLOSSARY.md)"""

    YES_NO = "yes_no"
    TEXT = "text"
    CHOICE = "choice"
    KINDS = ((YES_NO, "Yes or no"), (TEXT, "A short answer"), (CHOICE, "Multiple choice"))

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="questions")
    # A built-in question has one of BUILT_IN_KEYS. A host's own has a key that is never made from its words.
    key = models.CharField(max_length=40)
    words = models.CharField(max_length=80)
    # The kind of answer to a host's own question. Empty for a built-in one: its key says what its answer is.
    kind = models.CharField(max_length=10, choices=KINDS, blank=True)
    # The choices of a multiple-choice question, one on a line; a guest picks one. The database holds the default
    # too: code from before this column adds a question with no value for it.
    choices = models.TextField(blank=True, default="", db_default="")
    # A question that is not asked stays in the list, with its answers.
    asked = models.BooleanField(default=True)
    required = models.BooleanField(default=False)
    place = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ("place", "id")
        constraints = (models.UniqueConstraint(fields=("event", "key"), name="one_question_for_a_key"),)

    def __str__(self) -> str:
        return self.words

    @property
    def built_in(self) -> bool:
        return self.key in BUILT_IN_KEYS


class Reply(models.Model):
    """A household's answer to an event: coming or not, and what it says to the questions. (GLOSSARY.md)"""

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="replies")
    # The household's name as it was typed, and the same name folded (`names.key`): two spellings are one household.
    household = models.CharField(max_length=60)
    household_key = models.CharField(max_length=60)
    coming = models.BooleanField()
    headcount = models.PositiveSmallIntegerField(default=0)
    # Who is coming, in the household's own words.
    names = models.CharField(max_length=200, blank=True)
    dishes = models.ManyToManyField(Dish, related_name="replies", blank=True)
    # "Other", and what the household typed for it.
    other = models.BooleanField(default=False)
    other_detail = models.CharField(max_length=100, blank=True)
    # Allergies, or anything the cook should know. For the host only.
    food_note = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("created_at", "id")
        constraints = (models.UniqueConstraint(fields=("event", "household_key"), name="one_reply_for_a_household"),)

    def __str__(self) -> str:
        return self.household


class InvitedHousehold(models.Model):
    """One household on an event's invited list: a household the host means to invite. (GLOSSARY.md)

    The list gates nothing: any household can reply.
    """

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="invited")
    # The household's name as the host typed it, and the same name folded (`names.key`), as a reply's is.
    household = models.CharField(max_length=60)
    household_key = models.CharField(max_length=60)
    place = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ("place", "id")
        constraints = (models.UniqueConstraint(fields=("event", "household_key"), name="one_invited_household_for_a_name"),)

    def __str__(self) -> str:
        return self.household


class Answer(models.Model):
    """What one household says to one of the host's own questions. (GLOSSARY.md)"""

    reply = models.ForeignKey(Reply, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name="answers")
    value = models.CharField(max_length=200)

    class Meta:
        constraints = (models.UniqueConstraint(fields=("reply", "question"), name="one_answer_to_a_question"),)

    def __str__(self) -> str:
        return self.value


class SiteMail(models.Model):
    """How many emails the whole site sent, for every invitation together, in the day that started at `mail_day`
    (`mail_limits.LIMITS`). One row: its key is always 1, and the first email of the site makes it."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    mail_day = models.DateTimeField(null=True, blank=True)
    mail_day_count = models.PositiveSmallIntegerField(default=0, db_default=0)

    class Meta:
        constraints = (models.CheckConstraint(condition=models.Q(id=1), name="site_mail_one_row"),)

    def __str__(self) -> str:
        return "the site's mail"


class Feedback(models.Model):
    """A short note from a guest or the host for the developer. Kept, emailed when mail is set up, and listed
    under Links in host mode."""

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="feedback")
    # Text field: application limit is still 1,000 characters (see feedback.MAX_BODY and max_length).
    body = models.TextField(max_length=1000)
    # True when the host cookie sent it. False for a guest (named or not).
    from_host = models.BooleanField()
    # The family's name when this browser had replied; empty for host mode or an unnamed guest.
    household = models.CharField(max_length=60, blank=True)
    version = models.CharField(max_length=40)
    panel = models.CharField(max_length=20, blank=True)
    size = models.CharField(max_length=10)
    browser = models.CharField(max_length=120)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "id")
        indexes = (models.Index(fields=("event", "-created_at"), name="feedback_event_created"),)

    def __str__(self) -> str:
        return f"feedback {self.pk}"



class CleanupNotice(models.Model):
    """The daily job's promise to remove one item, made when the admin's email with its copy went (`cleanup.py`). The
    item goes on a run 7 or more days later, and its notice with it. An item is a town's pictures, or one event's
    details or its own picture."""

    TOWNS = "towns"
    DETAILS = "details"
    PICTURES = "pictures"
    STEPS = ((TOWNS, "Town pictures that no event names"), (DETAILS, "An event's personal details"), (PICTURES, "An event's own picture"))
    # `due`: 90 days after the event. `full`: the database is over the line.
    WHY = (("due", "Due"), ("full", "Full"))

    step = models.CharField(max_length=10, choices=STEPS)
    event = models.ForeignKey(Event, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    town = models.CharField(max_length=7, blank=True, default="")
    why = models.CharField(max_length=4, choices=WHY)
    sent_at = models.DateTimeField()

    class Meta:
        constraints = (
            # A town's item names its town and no event; an event's item names its event and no town.
            models.CheckConstraint(
                condition=(models.Q(step="towns", event__isnull=True) & ~models.Q(town="")) | (models.Q(step__in=("details", "pictures"), event__isnull=False, town="")),
                name="cleanup_notice_names_its_item",
            ),
            models.UniqueConstraint(fields=("step", "event"), condition=models.Q(event__isnull=False), name="one_notice_for_an_events_item"),
            models.UniqueConstraint(fields=("town",), condition=models.Q(step="towns"), name="one_notice_for_a_town"),
        )

    def __str__(self) -> str:
        return f"{self.step} {self.event_id or self.town}"
