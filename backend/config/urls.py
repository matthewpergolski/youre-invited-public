from django.urls import path

from events import pages
from events.api import api

urlpatterns = [
    path("", pages.page),
    # A guest's own list: the invitations this browser opened by their links.
    path("invitations", pages.your_invitations),
    path("api/calendar/<int:pk>/calendar.ics", pages.calendar_file),
    path("api/photo", pages.photo),
    path("api/earth.jpg", pages.earth),
    path("api/map/<str:size>/<int:level>.jpg", pages.map_picture),
    path("host/email-setup", pages.email_setup),
    # The admin's practice invitation: made-up data in the page, and the reply email of a look, from a sample reply.
    path("practice", pages.practice),
    path("practice/email", pages.practice_email),
    # The holder of a confirm code: the person who reads the host's address.
    path("email/confirm", pages.email_confirm),
    # Open to anyone: the picture of the card that an app shows for a link, an email's moving picture, and the note for
    # search engines.
    path("preview.png", pages.preview),
    path("preview/<str:key>.png", pages.theme_preview),
    path("preview/<str:key>.gif", pages.theme_motion),
    path("robots.txt", pages.robots),
    path("api/", api.urls),
]
