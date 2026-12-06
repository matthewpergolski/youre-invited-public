"""The shape of the backend: what is read where. These tests hold the joints that were built to be swapped."""

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

import manage
from config import checkout, env

BACKEND = Path(__file__).resolve().parent.parent
OURS = [path for path in BACKEND.rglob("*.py") if not {".venv", "tests", "migrations"} & set(path.relative_to(BACKEND).parts)]


class OnlyAccessKnowsWhoTest(SimpleTestCase):
    def test_no_other_part_reads_the_cookie_or_the_code(self):
        # Who a request is from is one module's answer. Another kind of check is then a change to that module alone.
        tells = re.compile(r"COOKIES|get_signed_cookie|set_signed_cookie|set_cookie|delete_cookie|INVITE_CODE|HOST_CODE|\.signing\b")
        for path in OURS:
            where = path.relative_to(BACKEND)
            if where.parts[0] == "access" or where == Path("config/env.py") or where == Path("config/settings.py"):
                continue
            for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                self.assertIsNone(tells.search(line), f"{where}:{number} reads what only access may read: {line.strip()}")

    def test_no_code_names_the_database_host(self):
        # The database is one setting. Any Postgres can stand behind it.
        for path in OURS:
            self.assertNotIn("supabase", path.read_text(encoding="utf-8").lower(), path.relative_to(BACKEND))

    def test_what_is_special_to_the_host_is_in_one_place(self):
        for path in OURS:
            if path.relative_to(BACKEND) == Path("config/env.py"):
                continue
            self.assertNotIn("vercel", path.read_text(encoding="utf-8").lower(), path.relative_to(BACKEND))

    def test_only_a_developers_command_can_say_this_is_a_developers_machine(self):
        # manage.py says so (runserver, test, migrate). The door a host uses (wsgi.py) never does,
        # so a site that guests open cannot fall back to the settings of a developer's machine.
        says = [str(path.relative_to(BACKEND)) for path in OURS if "INVITATIONS_LOCAL" in path.read_text(encoding="utf-8")]
        self.assertEqual(sorted(says), ["config/settings.py", "manage.py"])

    def test_no_file_that_the_app_reads_is_in_a_folder_the_host_takes_out(self):
        # The host serves a folder named "public" by itself, and leaves it out of the app: a file that the app
        # reads from one is there on a developer's machine and missing on the site.
        from events import pages

        for folder in (pages.PUBLIC, pages.PICTURES):
            self.assertNotIn("public", folder.relative_to(BACKEND).parts)
        self.assertTrue((pages.PUBLIC / "preview.png").is_file())
        self.assertEqual([str(path.relative_to(BACKEND)) for path in BACKEND.rglob("public") if ".venv" not in path.parts and "node_modules" not in path.parts], [])

    def test_no_accounts_and_no_admin(self):
        for app in settings.INSTALLED_APPS:
            self.assertNotIn(app, ("django.contrib.auth", "django.contrib.admin", "django.contrib.sessions"))


# What the host's settings look like when all are set. Made up.
HOSTED = {"DATABASE_URL": "postgresql://u.ref:pw@db.example.test:6543/postgres", "SECRET_KEY": "k" * 50, "INVITE_CODE": "a-code-for-guests"}


class ServersElsewhereTest(SimpleTestCase):
    """manage.py's answer for a test run, with made-up settings in the shell and in a made-up .env.local."""

    def elsewhere(self, shell, file=""):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / ".env.local").write_text(file, encoding="utf-8")
            with mock.patch.object(manage, "__file__", str(Path(folder) / "manage.py")), mock.patch.dict(os.environ, shell, clear=True):
                return manage.servers_elsewhere()

    def test_with_no_setting_it_is_this_machine(self):
        self.assertEqual(self.elsewhere({}), [])

    def test_each_name_of_this_machine_is_this_machine(self):
        for host in ("localhost", "127.0.0.1", "[::1]"):
            self.assertEqual(self.elsewhere({"DATABASE_URL": f"postgresql://{host}/x"}), [], host)
        self.assertEqual(self.elsewhere({"PGHOST": "::1", "PGHOSTADDR": "127.0.0.1"}), [])

    def test_the_shells_address_comes_before_the_files(self):
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://shell.example.test/x"}, "DATABASE_URL=postgresql://localhost/x"), ["shell.example.test"])
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://localhost/x"}, "DATABASE_URL=postgresql://file.example.test/x"), [])

    def test_the_files_address_counts_when_the_shell_has_none(self):
        self.assertEqual(self.elsewhere({}, "DATABASE_URL=postgresql://file.example.test/x"), ["file.example.test"])

    def test_pg_settings_count_from_the_shell_and_from_the_file(self):
        self.assertEqual(self.elsewhere({"PGHOST": "shell.example.test"}), ["shell.example.test"])
        self.assertEqual(self.elsewhere({}, "PGHOST=file.example.test"), ["file.example.test"])

    def test_an_address_with_a_host_overrides_pghost_but_not_pghostaddr(self):
        address = {"DATABASE_URL": "postgresql://localhost/x"}
        self.assertEqual(self.elsewhere({**address, "PGHOST": "other.example.test"}), [])
        self.assertEqual(self.elsewhere({**address, "PGHOSTADDR": "192.0.2.1"}), ["192.0.2.1"])

    def test_the_addresss_own_options_count(self):
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql:///x?host=option.example.test"}), ["option.example.test"])
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql:///x?hostaddr=192.0.2.1"}), ["192.0.2.1"])

    def test_a_host_in_the_address_comes_before_its_host_option(self):
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://db.example.invalid/x?host=localhost"}), ["db.example.invalid"])

    def test_a_list_of_hosts_counts_when_one_is_elsewhere(self):
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://localhost,db.example.invalid/x"}), ["localhost,db.example.invalid"])

    def test_a_name_that_only_starts_like_this_machine_is_elsewhere(self):
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://localhost.example.com/x"}), ["localhost.example.com"])

    def test_a_socket_folder_is_this_machine(self):
        self.assertEqual(self.elsewhere({"PGHOST": "/tmp"}), [])
        self.assertEqual(self.elsewhere({"PGHOST": "/var/run/postgresql"}), [])
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql:///x?host=/tmp"}), [])

    def test_a_list_that_starts_with_a_socket_folder_can_still_be_elsewhere(self):
        self.assertEqual(self.elsewhere({"PGHOST": "/tmp,db.example.invalid"}), ["/tmp,db.example.invalid"])
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql:///x?host=/tmp,db.example.invalid"}), ["/tmp,db.example.invalid"])

    def test_a_conninfo_option_is_named_since_it_can_name_any_host(self):
        for conninfo in ("host%3Ddb.example.invalid", "postgresql%3A%2F%2Fdb.example.invalid%2Fx", "hostaddr%3D192.0.2.1", "service%3Dsomewhere"):
            self.assertEqual(self.elsewhere({"DATABASE_URL": f"postgresql:///x?conninfo={conninfo}"}), ["a conninfo option"], conninfo)
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql://localhost/x?conninfo=hostaddr%3D192.0.2.1"}), ["a conninfo option"])

    def test_a_service_is_named_since_its_file_can_name_any_host(self):
        self.assertEqual(self.elsewhere({"PGSERVICE": "somewhere"}), ["the service somewhere"])
        self.assertEqual(self.elsewhere({"DATABASE_URL": "postgresql:///x?service=somewhere"}), ["the service somewhere"])


class SettingsFromTheEnvironmentTest(SimpleTestCase):

    def test_on_a_developers_machine_it_runs_with_no_settings_at_all(self):
        read = env.read({}, local=True)
        self.assertEqual((read["DEBUG"], read["INVITE_CODE"], read["DATABASES"]["default"]["NAME"]), (True, "", "invitations"))

    def test_a_developers_test_database_has_this_checkouts_name_and_a_site_has_none(self):
        self.assertEqual(env.read({}, local=True)["DATABASES"]["default"]["TEST"]["NAME"], checkout.names()["test_database"])
        self.assertNotIn("TEST", env.read(HOSTED, local=False)["DATABASES"]["default"])

    def test_a_sites_settings_load_with_the_checkout_file_absent(self):
        load = "import sys; sys.modules['config.checkout'] = None; import config.settings"
        done = subprocess.run([sys.executable, "-c", load], cwd=BACKEND, env=HOSTED, capture_output=True, text=True, check=False)
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_a_developers_command_can_ask_for_no_debug_pages(self):
        self.assertFalse(env.read({"NO_DEBUG_PAGES": "1"}, local=True)["DEBUG"])

    def test_on_a_site_each_secret_must_be_set(self):
        self.assertFalse(env.read(HOSTED, local=False)["DEBUG"])
        for missing in ("DATABASE_URL", "SECRET_KEY", "INVITE_CODE"):
            with self.assertRaises(ImproperlyConfigured, msg=missing) as stopped:
                env.read({key: value for key, value in HOSTED.items() if key != missing}, local=False)
            self.assertIn(missing, str(stopped.exception))
        with self.assertRaises(ImproperlyConfigured):
            env.read({**HOSTED, "SECRET_KEY": "short"}, local=False)

    def test_a_site_refuses_a_short_code_and_does_not_say_the_code(self):
        short = "Short-Code-0015"
        self.assertEqual(len(short), env.MIN_CODE_LENGTH - 1)
        for name in ("INVITE_CODE", "HOST_CODE"):
            with self.subTest(name), self.assertRaises(ImproperlyConfigured) as stopped:
                env.read({**HOSTED, name: short}, local=False)
            self.assertIn(name, str(stopped.exception))
            self.assertNotIn(short, str(stopped.exception))
        self.assertEqual(env.read({**HOSTED, "HOST_CODE": "h" * env.MIN_CODE_LENGTH}, local=False)["HOST_CODE"], "h" * env.MIN_CODE_LENGTH)
        # A site without HOST_CODE still starts, with no host mode.
        self.assertEqual(env.read(HOSTED, local=False)["HOST_CODE"], "")
        read = env.read({"INVITE_CODE": short, "HOST_CODE": short}, local=True)
        self.assertEqual((read["INVITE_CODE"], read["HOST_CODE"]), (short, short))

    def test_the_shortest_code_is_16_or_what_the_code_maker_makes(self):
        from events import invites

        self.assertEqual(env.MIN_CODE_LENGTH, min(16, len(invites.mint_guest_code()), len(invites.mint_host_code())))

    def test_a_site_never_signs_with_the_key_that_is_in_the_repo(self):
        with self.assertRaises(ImproperlyConfigured):
            env.read({**HOSTED, "SECRET_KEY": env.LOCAL_KEY}, local=False)
        # With nothing set at all, a site does not start. No flag from a host is needed for that.
        with self.assertRaises(ImproperlyConfigured):
            env.read({}, local=False)

    def test_the_database_address_is_read_whole(self):
        database = env.read({**HOSTED, "DATABASE_URL": "postgresql://name.ref:p%40ss%2Fword@db.example.test:6543/postgres?sslmode=require"}, local=False)["DATABASES"]["default"]
        self.assertEqual(
            (database["USER"], database["PASSWORD"], database["HOST"], database["PORT"], database["NAME"]),
            ("name.ref", "p@ss/word", "db.example.test", 6543, "postgres"),
        )
        # A function opens a connection for each request and shares a pool with others: nothing is kept between requests.
        self.assertEqual((database["CONN_MAX_AGE"], database["DISABLE_SERVER_SIDE_CURSORS"], database["OPTIONS"]["prepare_threshold"]), (0, True, None))
        self.assertEqual(database["OPTIONS"]["sslmode"], "require")

    def test_on_a_site_the_cookie_is_sent_over_https_only(self):
        self.assertTrue(env.read(HOSTED, local=False)["COOKIE_SECURE"])
        self.assertFalse(env.read({}, local=True)["COOKIE_SECURE"])


class ColdStartStaysLightTest(SimpleTestCase):
    def test_urls_load_without_pillow_or_smtplib(self):
        # A fresh process: the suite itself imports Pillow and smtplib in other tests, so only a child can prove
        # that a cold start of the routes leaves them out until a picture or a mail needs them.
        script = """
import os, sys
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
os.environ["INVITATIONS_LOCAL"] = "1"
import django
django.setup()
from config import urls  # noqa: F401
assert not any(name == "PIL" or name.startswith("PIL.") for name in sys.modules)
assert "smtplib" not in sys.modules
print("ok")
"""
        done = subprocess.run(
            [sys.executable, "-c", script],
            cwd=BACKEND,
            capture_output=True,
            text=True,
            env={**os.environ, "INVITATIONS_LOCAL": "1", "DJANGO_SETTINGS_MODULE": "config.settings"},
            check=False,
        )
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertIn("ok", done.stdout)
