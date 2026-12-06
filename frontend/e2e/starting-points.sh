#!/bin/sh
# The browser run's template database, and the two places a test starts from (e2e/fresh.ts), each as one SQL file.
# playwright.config.ts runs this once per run, in backend/, before the first server; each worker's database is then a
# copy of the template. The caller leaves out every PG* setting: only this machine's Postgres is touched.
#   e2e/starting-points.sh <template> <fresh.sql> <story.sql>
set -eu
template=$1 fresh=$2 story=$3

{ dropdb --if-exists "$template" && createdb "$template"; } || {
  echo "The browser tests could not make the database $template new. It is this checkout's. Is Postgres running? Does another run here hold it? Stop that run, then try again." >&2
  exit 1
}
export DATABASE_URL="postgresql:///$template"
uv run python manage.py migrate --no-input

# Every table emptied, then every row of the template put back, and each sequence set to the template's value: the
# state the template has now. Written beside its name, then moved there, so no run reads half a file.
# A request of the test before can still be open on the worker's server, and it takes the event first, then other
# tables. A truncate takes its tables one by one, so it could hold one of them while it waits for the event: a deadlock.
# So the reset takes every table at once or none, and tries again 5 ms later while a request holds one. After 10 s it
# gives up, and names the sessions that hold a table. A test that is stopped kills its psql: the server looks for a
# client that has gone every 100 ms (Postgres 14 or later), and ends the reset then, not when it gives up.
snapshot() {
  tables=$(psql --no-psqlrc --quiet --tuples-only --no-align --dbname "$template" --command \
    "select string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname = 'public'")
  {
    cat <<SQL
set local client_connection_check_interval = '100ms';
do \$\$
declare
  ends timestamptz := clock_timestamp() + interval '10 seconds';
  holders text;
begin
  loop
    begin
      lock table $tables in access exclusive mode nowait;
      return;
    exception when lock_not_available then
      if clock_timestamp() > ends then
        select string_agg(format('pid %s, %s, %s: %s', pid, coalesce(nullif(application_name, ''), 'no application_name'), state, left(query, 80)), '; ')
          into holders from pg_stat_activity
          where datname = current_database() and pid <> pg_backend_pid() and pid in (select pid from pg_locks where granted
            and database = (select oid from pg_database where datname = current_database())
            and relation in (select oid from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'));
        raise lock_not_available using
          message = 'The reset waited 10 s for its tables, and another session still holds one.',
          detail = coalesce('Held by ' || holders, 'The session that held it has ended.'),
          hint = 'See who holds a table now: select pid, application_name, state, query from pg_stat_activity where pid in (select pid from pg_locks where granted and relation is not null) and datname = current_database();';
      end if;
      perform pg_sleep(0.005);
    end;
  end loop;
end \$\$;
truncate $tables;
SQL
    pg_dump --data-only --no-owner --no-privileges "$template"
  } > "$1.part"
  mv "$1.part" "$1"
}

uv run python manage.py loaddata harvest_supper
snapshot "$fresh"
uv run python manage.py loaddata harvest_supper_story
snapshot "$story"
# Back to the fresh event, which every worker's database starts as.
psql --no-psqlrc --quiet --single-transaction --set ON_ERROR_STOP=1 --output /dev/null --file "$fresh" "$template"
