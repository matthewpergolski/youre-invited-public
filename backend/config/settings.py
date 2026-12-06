"""Django's settings. What differs between machines comes from `env.read`; the rest is the same everywhere."""

import os
from pathlib import Path

from . import env

BASE_DIR = Path(__file__).resolve().parent.parent

# manage.py sets INVITATIONS_LOCAL; the door a host uses (wsgi.py) does not. See `env.read`.
_outside = env.read(os.environ, local=os.environ.get("INVITATIONS_LOCAL") == "1")
DEBUG = _outside["DEBUG"]
SECRET_KEY = _outside["SECRET_KEY"]
DATABASES = _outside["DATABASES"]
ALLOWED_HOSTS = _outside["ALLOWED_HOSTS"]
SECURE_PROXY_SSL_HEADER = _outside["SECURE_PROXY_SSL_HEADER"]
# Read only by the `access` package: the codes on the end of the two links, and whether a cookie needs https.
INVITE_CODE = _outside["INVITE_CODE"]
HOST_CODE = _outside["HOST_CODE"]
COOKIE_SECURE = _outside["COOKIE_SECURE"]
OLD_COOKIE_KEY = _outside["OLD_COOKIE_KEY"]
# The commit this site was built from, when the host that built it says so.
COMMIT = _outside["COMMIT"]
SITE = _outside["SITE"]
SITE_URL = _outside["SITE_URL"]
MAIL = _outside["MAIL"]
MAIL_STAND_IN = _outside["MAIL_STAND_IN"]
MAP_STAND_IN = _outside["MAP_STAND_IN"]
COUNTING = _outside["COUNTING"]
NUMBERS = _outside["NUMBERS"]
OTHER_LINKS = _outside["OTHER_LINKS"]
DAILY_CALL_SECRET = _outside["DAILY_CALL_SECRET"]
CLEANUP = _outside["CLEANUP"]

# No accounts and no admin site: the two links are the keys. `tests/test_shape.py` holds this.
INSTALLED_APPS = [
    "django.contrib.staticfiles",
    "events",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "config.middleware.never_stored",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

USE_TZ = True
TIME_ZONE = "UTC"

# The frontend's build (`bun run build` in ../frontend) lands in web_build. The host serves it from its CDN.
WEB_BUILD = BASE_DIR / "web_build"
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [WEB_BUILD] if WEB_BUILD.is_dir() else []

# A guest's link code must not travel on to another site in the Referer header.
SECURE_REFERRER_POLICY = "no-referrer"
